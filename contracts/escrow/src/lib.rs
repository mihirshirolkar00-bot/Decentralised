// Escrow Contract — Core of the Freelancer Escrow & Reputation System
//
// Flow:
//   1. Client calls `create_job`  → deposits funds, job enters Pending state.
//   2. Freelancer calls `accept_job` → job enters Active state.
//   3. Freelancer calls `submit_work` → job enters Submitted state.
//   4a. Client calls `approve_work`  → funds released to freelancer,
//       Reputation contract updated via inter-contract call.
//   4b. Client calls `reject_work`   → Dispute contract opened via inter-contract call.
//   5.  After dispute resolves, `finalise_dispute` distributes funds.
//   6.  If client never acts, `timeout_release` auto-releases after deadline.

#![no_std]

#[cfg(test)]
mod test;

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short, token,
    Address, Env,
};

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/// Auto-release timeout: ~7 days at ~5 s/ledger = 120 960 ledgers.
const TIMEOUT_LEDGERS: u32 = 120_960;

// ---------------------------------------------------------------------------
// Data structures
// ---------------------------------------------------------------------------

#[contracttype]
#[derive(Clone, PartialEq, Debug)]
pub enum JobStatus {
    Pending,    // created, awaiting freelancer
    Active,     // freelancer accepted
    Submitted,  // work submitted, awaiting client review
    Approved,   // client approved, funds released
    Disputed,   // client rejected, dispute opened
    Resolved,   // dispute finalised
    TimedOut,   // auto-released after timeout
}

#[contracttype]
#[derive(Clone)]
pub struct Job {
    pub job_id: u64,
    pub client: Address,
    pub freelancer: Option<Address>,
    pub amount: i128,          // locked XLM/token amount in stroops
    pub status: JobStatus,
    pub created_at: u32,       // ledger sequence at creation
    pub description_hash: u64, // simple hash of job description (IPFS CID in prod)
    pub rating: u32,           // rating given by client (1–5), set on approval
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Job(u64),
    JobCount,
    /// Native token / payment token contract address.
    TokenContract,
    /// Reputation contract address for inter-contract calls.
    ReputationContract,
    /// Dispute contract address for inter-contract calls.
    DisputeContract,
    /// Admin address (platform).
    Admin,
}

// ---------------------------------------------------------------------------
// Reputation contract client (inter-contract call interface)
// ---------------------------------------------------------------------------

mod reputation_contract {
    soroban_sdk::contractimport!(
        file = "../../target/wasm32-unknown-unknown/release/reputation.wasm"
    );
}

// ---------------------------------------------------------------------------
// Dispute contract client (inter-contract call interface)
// ---------------------------------------------------------------------------

mod dispute_contract {
    soroban_sdk::contractimport!(
        file = "../../target/wasm32-unknown-unknown/release/dispute.wasm"
    );
}

// ---------------------------------------------------------------------------
// Contract
// ---------------------------------------------------------------------------

#[contract]
pub struct EscrowContract;

#[contractimpl]
impl EscrowContract {
    // -----------------------------------------------------------------------
    // One-time initialisation — store dependency contract addresses.
    // -----------------------------------------------------------------------
    pub fn initialize(
        env: Env,
        admin: Address,
        token_contract: Address,
        reputation_contract: Address,
        dispute_contract: Address,
    ) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("already initialised");
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::TokenContract, &token_contract);
        env.storage().instance().set(&DataKey::ReputationContract, &reputation_contract);
        env.storage().instance().set(&DataKey::DisputeContract, &dispute_contract);
        env.storage().instance().set(&DataKey::JobCount, &0u64);
    }

    // -----------------------------------------------------------------------
    // Client creates a job and deposits funds into escrow.
    // `description_hash` is a u64 fingerprint of the job description / IPFS CID.
    // -----------------------------------------------------------------------
    pub fn create_job(
        env: Env,
        client: Address,
        amount: i128,
        description_hash: u64,
    ) -> u64 {
        client.require_auth();

        if amount <= 0 {
            panic!("amount must be positive");
        }

        // Transfer funds from client to this escrow contract
        let token_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::TokenContract)
            .expect("not initialised");
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&client, &env.current_contract_address(), &amount);

        // Assign a unique job ID
        let job_id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::JobCount)
            .unwrap_or(0);
        let next_id = job_id + 1;
        env.storage().instance().set(&DataKey::JobCount, &next_id);

        let job = Job {
            job_id: next_id,
            client: client.clone(),
            freelancer: None,
            amount,
            status: JobStatus::Pending,
            created_at: env.ledger().sequence(),
            description_hash,
            rating: 0,
        };

        env.storage().persistent().set(&DataKey::Job(next_id), &job);

        // Emit job-created event for frontend indexing
        env.events().publish(
            (symbol_short!("ESC"), symbol_short!("created")),
            (next_id, client, amount),
        );

        next_id
    }

    // -----------------------------------------------------------------------
    // Freelancer accepts an open job.
    // -----------------------------------------------------------------------
    pub fn accept_job(env: Env, freelancer: Address, job_id: u64) {
        freelancer.require_auth();

        let mut job: Job = Self::load_job(&env, job_id);

        if job.status != JobStatus::Pending {
            panic!("job not available");
        }

        job.freelancer = Some(freelancer.clone());
        job.status = JobStatus::Active;
        env.storage().persistent().set(&DataKey::Job(job_id), &job);

        env.events().publish(
            (symbol_short!("ESC"), symbol_short!("accepted")),
            (job_id, freelancer),
        );
    }

    // -----------------------------------------------------------------------
    // Freelancer submits completed work.
    // -----------------------------------------------------------------------
    pub fn submit_work(env: Env, freelancer: Address, job_id: u64) {
        freelancer.require_auth();

        let mut job: Job = Self::load_job(&env, job_id);

        // Verify caller is the assigned freelancer
        let assigned = job.freelancer.clone().expect("no freelancer assigned");
        if assigned != freelancer {
            panic!("not the assigned freelancer");
        }

        if job.status != JobStatus::Active {
            panic!("job not active");
        }

        job.status = JobStatus::Submitted;
        env.storage().persistent().set(&DataKey::Job(job_id), &job);

        env.events().publish(
            (symbol_short!("ESC"), symbol_short!("submitted")),
            (job_id, freelancer),
        );
    }

    // -----------------------------------------------------------------------
    // Client approves work → release funds + update reputation.
    // `rating` is 1–5 stars.
    // -----------------------------------------------------------------------
    pub fn approve_work(env: Env, client: Address, job_id: u64, rating: u32) {
        client.require_auth();

        let mut job: Job = Self::load_job(&env, job_id);

        if job.client != client {
            panic!("not the job client");
        }
        if job.status != JobStatus::Submitted {
            panic!("work not submitted yet");
        }

        let freelancer = job.freelancer.clone().expect("no freelancer");

        // Release escrowed funds to freelancer
        let token_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::TokenContract)
            .expect("not initialised");
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&env.current_contract_address(), &freelancer, &job.amount);

        job.status = JobStatus::Approved;
        job.rating = rating.min(5).max(1);
        env.storage().persistent().set(&DataKey::Job(job_id), &job);

        // ── Inter-contract call: update reputation ──────────────────────────
        let rep_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::ReputationContract)
            .expect("not initialised");
        let rep_client = reputation_contract::Client::new(&env, &rep_addr);
        rep_client.record_completion(&freelancer, &client, &job.rating, &true);

        // Emit funds-released event
        env.events().publish(
            (symbol_short!("ESC"), symbol_short!("released")),
            (job_id, freelancer, job.amount),
        );
    }

    // -----------------------------------------------------------------------
    // Client rejects work → open a dispute.
    // -----------------------------------------------------------------------
    pub fn reject_work(env: Env, client: Address, job_id: u64) {
        client.require_auth();

        let mut job: Job = Self::load_job(&env, job_id);

        if job.client != client {
            panic!("not the job client");
        }
        if job.status != JobStatus::Submitted {
            panic!("work not submitted yet");
        }

        let freelancer = job.freelancer.clone().expect("no freelancer");

        job.status = JobStatus::Disputed;
        env.storage().persistent().set(&DataKey::Job(job_id), &job);

        // ── Inter-contract call: open dispute ───────────────────────────────
        let disp_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::DisputeContract)
            .expect("not initialised");
        let disp_client = dispute_contract::Client::new(&env, &disp_addr);
        disp_client.open_dispute(&job_id, &client, &freelancer, &job.amount);

        // Emit dispute-raised event
        env.events().publish(
            (symbol_short!("ESC"), symbol_short!("disputed")),
            (job_id, client, freelancer),
        );
    }

    // -----------------------------------------------------------------------
    // Finalise a resolved dispute — distribute funds per outcome.
    // Anyone can call this after the dispute contract resolves.
    // -----------------------------------------------------------------------
    pub fn finalise_dispute(env: Env, job_id: u64) {
        let mut job: Job = Self::load_job(&env, job_id);

        if job.status != JobStatus::Disputed {
            panic!("job not in disputed state");
        }

        let freelancer = job.freelancer.clone().expect("no freelancer");

        // Query dispute outcome from dispute contract
        let disp_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::DisputeContract)
            .expect("not initialised");
        let disp_client = dispute_contract::Client::new(&env, &disp_addr);
        let dispute = disp_client.get_dispute(&job_id);

        // Check dispute is resolved (not open)
        // dispute_contract::DisputeStatus::Open == 0 variant
        // We use the raw status check via the imported type
        use dispute_contract::DisputeStatus;
        let recipient = match dispute.status {
            DisputeStatus::ResolvedForFreelancer => freelancer.clone(),
            DisputeStatus::ResolvedForClient => job.client.clone(),
            DisputeStatus::Open => panic!("dispute not yet resolved"),
        };

        let freelancer_won = recipient == freelancer;

        // Transfer escrowed funds to winner
        let token_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::TokenContract)
            .expect("not initialised");
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&env.current_contract_address(), &recipient, &job.amount);

        job.status = JobStatus::Resolved;
        env.storage().persistent().set(&DataKey::Job(job_id), &job);

        // Update reputation after dispute resolution
        let rep_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::ReputationContract)
            .expect("not initialised");
        let rep_client = reputation_contract::Client::new(&env, &rep_addr);
        // Rating of 3 (neutral) for dispute-resolved jobs
        rep_client.record_completion(&freelancer, &job.client, &3u32, &freelancer_won);

        env.events().publish(
            (symbol_short!("ESC"), symbol_short!("resolved")),
            (job_id, recipient, job.amount),
        );
    }

    // -----------------------------------------------------------------------
    // Auto-release funds to freelancer after timeout if client never acts.
    // -----------------------------------------------------------------------
    pub fn timeout_release(env: Env, job_id: u64) {
        let mut job: Job = Self::load_job(&env, job_id);

        if job.status != JobStatus::Submitted {
            panic!("job not in submitted state");
        }

        let current_ledger = env.ledger().sequence();
        if current_ledger <= job.created_at + TIMEOUT_LEDGERS {
            panic!("timeout not reached yet");
        }

        let freelancer = job.freelancer.clone().expect("no freelancer");

        // Release funds to freelancer
        let token_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::TokenContract)
            .expect("not initialised");
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&env.current_contract_address(), &freelancer, &job.amount);

        job.status = JobStatus::TimedOut;
        env.storage().persistent().set(&DataKey::Job(job_id), &job);

        env.events().publish(
            (symbol_short!("ESC"), symbol_short!("timeout")),
            (job_id, freelancer, job.amount),
        );
    }

    // -----------------------------------------------------------------------
    // Read a job record.
    // -----------------------------------------------------------------------
    pub fn get_job(env: Env, job_id: u64) -> Job {
        Self::load_job(&env, job_id)
    }

    // -----------------------------------------------------------------------
    // Return the total number of jobs created.
    // -----------------------------------------------------------------------
    pub fn get_job_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::JobCount)
            .unwrap_or(0)
    }

    // -----------------------------------------------------------------------
    // Internal helpers
    // -----------------------------------------------------------------------

    fn load_job(env: &Env, job_id: u64) -> Job {
        env.storage()
            .persistent()
            .get(&DataKey::Job(job_id))
            .expect("job not found")
    }
}
