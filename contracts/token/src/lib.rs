// FLT Token Contract — Soroban-native fungible token
// Used for dispute voting and platform fees across the escrow system.
// Implements a simple mintable token with admin-controlled supply.

#![no_std]

#[cfg(test)]
mod test;

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short,
    Address, Env, String,
};

// ---------------------------------------------------------------------------
// Storage keys
// ---------------------------------------------------------------------------

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    TotalSupply,
    Balance(Address),
    Name,
    Symbol,
}

// ---------------------------------------------------------------------------
// Contract
// ---------------------------------------------------------------------------

#[contract]
pub struct FltToken;

#[contractimpl]
impl FltToken {
    // -----------------------------------------------------------------------
    // Initialise the token with an admin and mint the initial supply.
    // -----------------------------------------------------------------------
    pub fn initialize(env: Env, admin: Address, supply: i128, name: String, symbol: String) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("already initialised");
        }

        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::TotalSupply, &supply);
        env.storage().instance().set(&DataKey::Name, &name);
        env.storage().instance().set(&DataKey::Symbol, &symbol);

        // Mint initial supply to admin
        env.storage().persistent().set(&DataKey::Balance(admin.clone()), &supply);

        env.events().publish(
            (symbol_short!("FLT"), symbol_short!("init")),
            (admin, supply),
        );
    }

    // -----------------------------------------------------------------------
    // Mint additional tokens to an address — admin only.
    // -----------------------------------------------------------------------
    pub fn mint(env: Env, to: Address, amount: i128) {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();

        let current_balance: i128 = env
            .storage()
            .persistent()
            .get(&DataKey::Balance(to.clone()))
            .unwrap_or(0);
        env.storage()
            .persistent()
            .set(&DataKey::Balance(to.clone()), &(current_balance + amount));

        let current_supply: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalSupply)
            .unwrap_or(0);
        env.storage()
            .instance()
            .set(&DataKey::TotalSupply, &(current_supply + amount));

        env.events().publish(
            (symbol_short!("FLT"), symbol_short!("mint")),
            (to, amount),
        );
    }

    // -----------------------------------------------------------------------
    // Transfer tokens between addresses.
    // -----------------------------------------------------------------------
    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();

        let from_balance: i128 = env
            .storage()
            .persistent()
            .get(&DataKey::Balance(from.clone()))
            .unwrap_or(0);

        if from_balance < amount {
            panic!("insufficient balance");
        }

        env.storage()
            .persistent()
            .set(&DataKey::Balance(from.clone()), &(from_balance - amount));

        let to_balance: i128 = env
            .storage()
            .persistent()
            .get(&DataKey::Balance(to.clone()))
            .unwrap_or(0);
        env.storage()
            .persistent()
            .set(&DataKey::Balance(to.clone()), &(to_balance + amount));

        env.events().publish(
            (symbol_short!("FLT"), symbol_short!("xfer")),
            (from, to, amount),
        );
    }

    // -----------------------------------------------------------------------
    // Return the balance of an address.
    // -----------------------------------------------------------------------
    pub fn balance(env: Env, address: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Balance(address))
            .unwrap_or(0)
    }

    // -----------------------------------------------------------------------
    // Return the total minted supply.
    // -----------------------------------------------------------------------
    pub fn total_supply(env: Env) -> i128 {
        env.storage().instance().get(&DataKey::TotalSupply).unwrap_or(0)
    }

    // -----------------------------------------------------------------------
    // Return the admin address.
    // -----------------------------------------------------------------------
    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }
}
