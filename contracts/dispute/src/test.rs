// Unit tests for the Dispute contract

#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env};

fn setup(env: &Env) -> (Address, Address, Address, Address, DisputeContractClient) {
    let token_id = Address::generate(env);
    let escrow_id = Address::generate(env);
    let contract_id = env.register(DisputeContract, ());
    let client = DisputeContractClient::new(env, &contract_id);
    client.initialize(&token_id, &escrow_id);
    (token_id, escrow_id, contract_id.clone(), contract_id, client)
}

#[test]
fn test_open_dispute() {
    let env = Env::default();
    env.mock_all_auths();

    let (_, _, _, _, client) = setup(&env);

    let job_client = Address::generate(&env);
    let freelancer = Address::generate(&env);

    let job_id = client.open_dispute(&1u64, &job_client, &freelancer, &1_000_000i128);
    assert_eq!(job_id, 1u64);

    let dispute = client.get_dispute(&1u64);
    assert_eq!(dispute.job_id, 1u64);
    assert_eq!(dispute.escrow_amount, 1_000_000i128);
}

#[test]
#[should_panic(expected = "dispute already exists")]
fn test_duplicate_dispute_panics() {
    let env = Env::default();
    env.mock_all_auths();

    let (_, _, _, _, client) = setup(&env);
    let job_client = Address::generate(&env);
    let freelancer = Address::generate(&env);

    client.open_dispute(&1u64, &job_client, &freelancer, &1_000_000i128);
    client.open_dispute(&1u64, &job_client, &freelancer, &1_000_000i128); // should panic
}
