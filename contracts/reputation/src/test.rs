// Unit tests for the Reputation contract

#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env};

#[test]
fn test_record_and_read_reputation() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(ReputationContract, ());
    let client = ReputationContractClient::new(&env, &contract_id);

    let escrow = Address::generate(&env);
    let freelancer = Address::generate(&env);
    let job_client = Address::generate(&env);

    client.set_authorised_caller(&escrow);
    client.record_completion(&freelancer, &job_client, &5u32, &true);

    let rep = client.get_reputation(&freelancer);
    assert_eq!(rep.total_jobs, 1);
    assert_eq!(rep.successful_jobs, 1);
    // average_rating = (5 * 100) / 1 = 500
    assert_eq!(rep.average_rating, 500);
}

#[test]
fn test_multiple_jobs_average() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(ReputationContract, ());
    let client = ReputationContractClient::new(&env, &contract_id);

    let escrow = Address::generate(&env);
    let freelancer = Address::generate(&env);
    let job_client = Address::generate(&env);

    client.set_authorised_caller(&escrow);

    client.record_completion(&freelancer, &job_client, &4u32, &true);
    client.record_completion(&freelancer, &job_client, &2u32, &false);

    let rep = client.get_reputation(&freelancer);
    assert_eq!(rep.total_jobs, 2);
    assert_eq!(rep.successful_jobs, 1);
    // average = (400 + 200) / 2 = 300
    assert_eq!(rep.average_rating, 300);
}

#[test]
#[should_panic(expected = "authorised caller already set")]
fn test_cannot_reinitialise() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(ReputationContract, ());
    let client = ReputationContractClient::new(&env, &contract_id);

    let escrow = Address::generate(&env);
    client.set_authorised_caller(&escrow);
    client.set_authorised_caller(&escrow); // should panic
}
