// Unit tests for the FLT Token contract

#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, String};

#[test]
fn test_total_supply_after_init() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(FltToken, ());
    let client = FltTokenClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let name = String::from_str(&env, "Freelancer Token");
    let symbol = String::from_str(&env, "FLT");

    client.initialize(&admin, &1_000_000_000i128, &name, &symbol);

    assert_eq!(client.total_supply(), 1_000_000_000i128);
    assert_eq!(client.admin(), admin);
    assert_eq!(client.balance(&admin), 1_000_000_000i128);
}

#[test]
fn test_mint_increases_supply_and_balance() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(FltToken, ());
    let client = FltTokenClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let recipient = Address::generate(&env);
    let name = String::from_str(&env, "Freelancer Token");
    let symbol = String::from_str(&env, "FLT");

    client.initialize(&admin, &1_000_000_000i128, &name, &symbol);
    client.mint(&recipient, &500_000i128);

    assert_eq!(client.balance(&recipient), 500_000i128);
    assert_eq!(client.total_supply(), 1_000_500_000i128);
}

#[test]
fn test_transfer() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(FltToken, ());
    let client = FltTokenClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let recipient = Address::generate(&env);
    let name = String::from_str(&env, "Freelancer Token");
    let symbol = String::from_str(&env, "FLT");

    client.initialize(&admin, &1_000_000i128, &name, &symbol);
    client.transfer(&admin, &recipient, &250_000i128);

    assert_eq!(client.balance(&admin), 750_000i128);
    assert_eq!(client.balance(&recipient), 250_000i128);
}

#[test]
#[should_panic(expected = "already initialised")]
fn test_double_init_panics() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(FltToken, ());
    let client = FltTokenClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let name = String::from_str(&env, "Freelancer Token");
    let symbol = String::from_str(&env, "FLT");

    client.initialize(&admin, &1_000_000_000i128, &name, &symbol);
    client.initialize(&admin, &1_000_000_000i128, &name, &symbol);
}

#[test]
#[should_panic(expected = "insufficient balance")]
fn test_transfer_insufficient_balance_panics() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(FltToken, ());
    let client = FltTokenClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let recipient = Address::generate(&env);
    let name = String::from_str(&env, "Freelancer Token");
    let symbol = String::from_str(&env, "FLT");

    client.initialize(&admin, &100i128, &name, &symbol);
    client.transfer(&admin, &recipient, &200i128); // should panic
}
