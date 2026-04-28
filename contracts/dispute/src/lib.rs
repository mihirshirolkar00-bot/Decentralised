// Dispute Resolution Contract
// Triggered by the Escrow contract when a client rejects submitted work.
// Voters stake FLT tokens; majority decides the outcome.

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

/// Minimum stake required to cast a vote (in stroops / base units).
const MIN_STAKE: i128 = 1_000_000;
/// Voting window in ledgers (~5 seconds each; 720 ≈ 1 hour).
const VOTING_WINDOW_LEDGERS: u32 = 720;

// ---------------------------------------------------------------------------
// Data structures
// ---------------------------------------------------------------------------

#[contracttype]
#[derive(Clone, PartialEq)]
pub enum DisputeStatus {
    Open,
    ResolvedForFreelancer,
    ResolvedForClient,
}

#[contracttype]
#[derive(Clone)]
pub struct Dispute {
    pub job_id: u64,
    pub client: Address,
    pub freelancer: Address,
    pub escrow_amount: i128,
    pub status: DisputeStatus,
    /// Ledger number when dispute was opened.
    pub opened_at: u32,
    /// Weighted votes for releasing funds to freelancer.
    pub votes_freelancer: i128,
    /// Weighted votes for refunding the client.
    pub votes_client: i128,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Dispute(u64),
    /// FLT token contract address used for staking.
    TokenContract,
    /// Escrow contract address — only it may open disputes.
    EscrowContract,
    /// Stake record per (job_id, voter).
    Stake(u64, Address),
    /// Vote direction per (job_id, voter): true = freelancer, false = client.
    VoteDir(u64, Address),
    /// Running dispute counter.
    DisputeCount,
}

// ---------------------------------------------------------------------------
// Contract
// ---------------------------------------------------------------------------

#[contract]
pub struct DisputeContract;

#[contractimpl]
impl DisputeContract {
    // -----------------------------------------------------------------------
    // One-time initialisation — store token and escrow contract addresses.
    // -----------------------------------------------------------------------
    pub fn initialize(env: Env, token_contract: Address, escrow_contract: Address) {
        if env.storage().instance().has(&DataKey::TokenContract) {
            panic!("already initialised");
        }
        env.storage().instance().set(&DataKey::TokenContract, &token_contract);
        env.storage().instance().set(&DataKey::EscrowContract, &escrow_contract);
        env.storage().instance().set(&DataKey::DisputeCount, &0u64);
    }

    // -----------------------------------------------------------------------
    // Open a new dispute — called by the Escrow contract only.
    // -----------------------------------------------------------------------
    pub fn open_dispute(
        env: Env,
        job_id: u64,
        client: Address,
        freelancer: Address,
        escrow_amount: i128,
    ) -> u64 {
        // Only the registered escrow contract may open disputes
        let escrow: Address = env
            .storage()
            .instance()
            .get(&DataKey::EscrowContract)
            .expect("not initialised");
        escrow.require_auth();

        // Ensure no duplicate dispute for same job
        if env.storage().persistent().has(&DataKey::Dispute(job_id)) {
            panic!("dispute already exists for this job");
        }

        let dispute = Dispute {
            job_id,
            client: client.clone(),
            freelancer: freelancer.clone(),
            escrow_amount,
            status: DisputeStatus::Open,
            opened_at: env.ledger().sequence(),
            votes_freelancer: 0,
            votes_client: 0,
        };

        env.storage().persistent().set(&DataKey::Dispute(job_id), &dispute);

        // Emit event for frontend indexing
        env.events().publish(
            (symbol_short!("DISP"), symbol_short!("open")),
            (job_id, client, freelancer, escrow_amount),
        );

        job_id
    }

    // -----------------------------------------------------------------------
    // Cast a vote by staking FLT tokens.
    // `vote_for_freelancer` = true  → vote to release funds to freelancer
    // `vote_for_freelancer` = false → vote to refund client
    // -----------------------------------------------------------------------
    pub fn vote(env: Env, voter: Address, job_id: u64, vote_for_freelancer: bool, stake: i128) {
        voter.require_auth();

        // Validate stake minimum
        if stake < MIN_STAKE {
            panic!("stake below minimum");
        }

        // Load dispute and verify it is still open
        let mut dispute: Dispute = env
            .storage()
            .persistent()
            .get(&DataKey::Dispute(job_id))
            .expect("dispute not found");

        if dispute.status != DisputeStatus::Open {
            panic!("dispute already resolved");
        }

        // Enforce voting window
        let current_ledger = env.ledger().sequence();
        if current_ledger > dispute.opened_at + VOTING_WINDOW_LEDGERS {
            panic!("voting window closed");
        }

        // Prevent double-voting
        if env.storage().persistent().has(&DataKey::Stake(job_id, voter.clone())) {
            panic!("already voted");
        }

        // Transfer stake from voter to this contract
        let token_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::TokenContract)
            .expect("not initialised");
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&voter, &env.current_contract_address(), &stake);

        // Record stake and vote direction
        env.storage().persistent().set(&DataKey::Stake(job_id, voter.clone()), &stake);
        env.storage().persistent().set(&DataKey::VoteDir(job_id, voter.clone()), &vote_for_freelancer);

        // Accumulate weighted votes
        if vote_for_freelancer {
            dispute.votes_freelancer += stake;
        } else {
            dispute.votes_client += stake;
        }
        env.storage().persistent().set(&DataKey::Dispute(job_id), &dispute);

        env.events().publish(
            (symbol_short!("DISP"), symbol_short!("vote")),
            (job_id, voter, vote_for_freelancer, stake),
        );
    }

    // -----------------------------------------------------------------------
    // Resolve the dispute after the voting window closes.
    // Returns true if freelancer wins, false if client wins.
    // -----------------------------------------------------------------------
    pub fn resolve(env: Env, job_id: u64) -> bool {
        let mut dispute: Dispute = env
            .storage()
            .persistent()
            .get(&DataKey::Dispute(job_id))
            .expect("dispute not found");

        if dispute.status != DisputeStatus::Open {
            panic!("already resolved");
        }

        // Voting window must have closed
        let current_ledger = env.ledger().sequence();
        if current_ledger <= dispute.opened_at + VOTING_WINDOW_LEDGERS {
            panic!("voting window still open");
        }

        // Majority decision — ties go to freelancer (benefit of the doubt)
        let freelancer_wins = dispute.votes_freelancer >= dispute.votes_client;

        dispute.status = if freelancer_wins {
            DisputeStatus::ResolvedForFreelancer
        } else {
            DisputeStatus::ResolvedForClient
        };

        env.storage().persistent().set(&DataKey::Dispute(job_id), &dispute);

        env.events().publish(
            (symbol_short!("DISP"), symbol_short!("resolve")),
            (job_id, freelancer_wins),
        );

        freelancer_wins
    }

    // -----------------------------------------------------------------------
    // Claim staked tokens back after resolution.
    // Winning side gets their stake returned; losing side forfeits to treasury.
    // -----------------------------------------------------------------------
    pub fn claim_stake(env: Env, voter: Address, job_id: u64) {
        voter.require_auth();

        let dispute: Dispute = env
            .storage()
            .persistent()
            .get(&DataKey::Dispute(job_id))
            .expect("dispute not found");

        if dispute.status == DisputeStatus::Open {
            panic!("dispute not yet resolved");
        }

        let stake: i128 = env
            .storage()
            .persistent()
            .get(&DataKey::Stake(job_id, voter.clone()))
            .expect("no stake found");

        let voted_freelancer: bool = env
            .storage()
            .persistent()
            .get(&DataKey::VoteDir(job_id, voter.clone()))
            .expect("no vote found");

        let freelancer_won = dispute.status == DisputeStatus::ResolvedForFreelancer;

        // Return stake only to the winning side
        if voted_freelancer == freelancer_won {
            let token_addr: Address = env
                .storage()
                .instance()
                .get(&DataKey::TokenContract)
                .expect("not initialised");
            let token_client = token::Client::new(&env, &token_addr);
            token_client.transfer(&env.current_contract_address(), &voter, &stake);
        }

        // Remove stake record to prevent double-claim
        env.storage().persistent().remove(&DataKey::Stake(job_id, voter.clone()));
        env.storage().persistent().remove(&DataKey::VoteDir(job_id, voter));
    }

    // -----------------------------------------------------------------------
    // Read a dispute record.
    // -----------------------------------------------------------------------
    pub fn get_dispute(env: Env, job_id: u64) -> Dispute {
        env.storage()
            .persistent()
            .get(&DataKey::Dispute(job_id))
            .expect("dispute not found")
    }
}
