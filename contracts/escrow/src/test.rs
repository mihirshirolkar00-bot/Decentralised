// Unit tests for the Escrow contract

#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env};

// Minimal mock token contract for testing
mod mock_token {
    use soroban_sdk::{contract, contractimpl, contracttype, Address, Env};

    #[contracttype]
    #[derive(Clone)]
    pub enum DataKey {
        Balance(Address),
    }

    #[contract]
    pub struct MockToken;

    #[contractimpl]
    impl MockToken {
        pub fn mint(env: Env, to: Address, amount: i128) {
            let bal: i128 = env
                .storage()
                .persistent()
                .get(&DataKey::Balance(to.clone()))
                .unwrap_or(0);
            env.storage()
                .persistent()
                .set(&DataKey::Balance(to.clone()), &(bal + amount));
        }

        pub fn transfer(env: Env, from: Address, _to: Address, amount: i128) {
            let bal: i128 = env
                .storage()
                .persistent()
                .get(&DataKey::Balance(from.clone()))
                .unwrap_or(0);
            if bal < amount {
                panic!("insufficient balance");
            }
            env.storage()
                .persistent()
                .set(&DataKey::Balance(from.clone()), &(bal - amount));
        }

        pub fn balance(env: Env, address: Address) -> i128 {
            env.storage()
                .persistent()
                .get(&DataKey::Balance(address))
                .unwrap_or(0)
        }
    }
}

fn setup(env: &Env) -> (Address, Address, Address, Address, EscrowContractClient) {
    let admin = Address::generate(env);
    let reputation = Address::generate(env);
    let dispute = Address::generate(env);

    // Deploy mock token
    let token = env.register(mock_token::MockToken, ());

    let contract_id = env.register(EscrowContract, ());
    let client = EscrowContractClient::new(env, &contract_id);
    client.initialize(&admin, &token, &reputation, &dispute);

    (admin, token, reputation, dispute, client)
}

#[test]
fn test_create_job_increments_count() {
    let env = Env::default();
    env.mock_all_auths();

    let (_, token, _, _, client) = setup(&env);

    // Fund the client account in the mock token
    let job_client = Address::generate(&env);
    let token_client = mock_token::MockTokenClient::new(&env, &token);
    token_client.mint(&job_client, &10_000_000i128);

    let job_id = client.create_job(&job_client, &1_000_000i128, &42u64);
    assert_eq!(job_id, 1u64);
    assert_eq!(client.get_job_count(), 1u64);
}

#[test]
fn test_create_multiple_jobs() {
    let env = Env::default();
    env.mock_all_auths();

    let (_, token, _, _, client) = setup(&env);
    let job_client = Address::generate(&env);
    let token_client = mock_token::MockTokenClient::new(&env, &token);
    token_client.mint(&job_client, &10_000_000i128);

    let id1 = client.create_job(&job_client, &1_000_000i128, &1u64);
    let id2 = client.create_job(&job_client, &2_000_000i128, &2u64);
    assert_eq!(id1, 1u64);
    assert_eq!(id2, 2u64);
    assert_eq!(client.get_job_count(), 2u64);
}

#[test]
fn test_get_job_returns_correct_data() {
    let env = Env::default();
    env.mock_all_auths();

    let (_, token, _, _, client) = setup(&env);
    let job_client = Address::generate(&env);
    let token_client = mock_token::MockTokenClient::new(&env, &token);
    token_client.mint(&job_client, &10_000_000i128);

    client.create_job(&job_client, &5_000_000i128, &99u64);
    let job = client.get_job(&1u64);

    assert_eq!(job.job_id, 1u64);
    assert_eq!(job.client, job_client);
    assert_eq!(job.amount, 5_000_000i128);
    assert_eq!(job.description_hash, 99u64);
    assert_eq!(job.status, JobStatus::Pending);
    assert!(job.freelancer.is_none());
}

#[test]
#[should_panic(expected = "amount must be positive")]
fn test_create_job_zero_amount_panics() {
    let env = Env::default();
    env.mock_all_auths();

    let (_, _, _, _, client) = setup(&env);
    let job_client = Address::generate(&env);
    client.create_job(&job_client, &0i128, &1u64);
}

#[test]
#[should_panic(expected = "already initialised")]
fn test_double_init_panics() {
    let env = Env::default();
    env.mock_all_auths();

    let (admin, token, reputation, dispute, client) = setup(&env);
    client.initialize(&admin, &token, &reputation, &dispute);
}
