// Reputation Contract
// Tracks on-chain reputation for both clients and freelancers.
// Called by the Escrow contract after job completion via inter-contract call.

#![no_std]

#[cfg(test)]
mod test;

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short, Address, Env,
};

// ---------------------------------------------------------------------------
// Data structures
// ---------------------------------------------------------------------------

/// Reputation record stored per address.
#[contracttype]
#[derive(Clone, Default)]
pub struct ReputationRecord {
    pub total_jobs: u32,
    pub successful_jobs: u32,
    /// Stored as integer (0–500 representing 0.0–5.0 stars × 100).
    pub rating_sum: u32,
    /// Computed average = rating_sum / total_jobs (×100 precision).
    pub average_rating: u32,
}

/// Storage key per address.
#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    /// Reputation record keyed by user address.
    Record(Address),
    /// Authorised caller — only the escrow contract may update records.
    AuthorisedCaller,
}

// ---------------------------------------------------------------------------
// Contract
// ---------------------------------------------------------------------------

#[contract]
pub struct ReputationContract;

#[contractimpl]
impl ReputationContract {
    // -----------------------------------------------------------------------
    // Set the single authorised caller (the escrow contract address).
    // Must be called once after deployment.
    // -----------------------------------------------------------------------
    pub fn set_authorised_caller(env: Env, caller: Address) {
        // Only allow setting once
        if env.storage().instance().has(&DataKey::AuthorisedCaller) {
            panic!("authorised caller already set");
        }
        env.storage().instance().set(&DataKey::AuthorisedCaller, &caller);
    }

    // -----------------------------------------------------------------------
    // Record a completed job for both parties.
    // `rating` is 1–5 (multiplied by 100 internally for precision).
    // Called exclusively by the escrow contract.
    // -----------------------------------------------------------------------
    pub fn record_completion(
        env: Env,
        freelancer: Address,
        client: Address,
        rating: u32,   // 1–5
        success: bool, // true = job approved, false = dispute resolved
    ) {
        // Validate caller is the authorised escrow contract
        Self::require_authorised(&env);

        // Clamp rating to valid range
        let clamped_rating = rating.min(5).max(1);

        // Update freelancer record
        Self::update_record(&env, &freelancer, clamped_rating, success);
        // Update client record (clients also build reputation)
        Self::update_record(&env, &client, clamped_rating, success);

        // Emit event for indexers
        env.events().publish(
            (symbol_short!("REP"), symbol_short!("update")),
            (freelancer, client, clamped_rating, success),
        );
    }

    // -----------------------------------------------------------------------
    // Read reputation for any address.
    // -----------------------------------------------------------------------
    pub fn get_reputation(env: Env, user: Address) -> ReputationRecord {
        env.storage()
            .persistent()
            .get(&DataKey::Record(user))
            .unwrap_or_default()
    }

    // -----------------------------------------------------------------------
    // Internal helpers
    // -----------------------------------------------------------------------

    fn require_authorised(env: &Env) {
        let caller: Address = env
            .storage()
            .instance()
            .get(&DataKey::AuthorisedCaller)
            .expect("authorised caller not set");
        caller.require_auth();
    }

    fn update_record(env: &Env, user: &Address, rating: u32, success: bool) {
        let key = DataKey::Record(user.clone());
        let mut record: ReputationRecord = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or_default();

        record.total_jobs += 1;
        if success {
            record.successful_jobs += 1;
        }
        record.rating_sum += rating * 100; // store with ×100 precision
        record.average_rating = record.rating_sum / record.total_jobs;

        env.storage().persistent().set(&key, &record);
    }
}
