// Central configuration — update contract addresses after deployment

export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const SOROBAN_RPC_URL = "https://soroban-testnet.stellar.org";

// Contract addresses — replace with actual deployed addresses
export const CONTRACT_ADDRESSES = {
  escrow:     import.meta.env.VITE_ESCROW_CONTRACT     ?? "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
  reputation: import.meta.env.VITE_REPUTATION_CONTRACT ?? "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
  dispute:    import.meta.env.VITE_DISPUTE_CONTRACT    ?? "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
  token:      import.meta.env.VITE_TOKEN_CONTRACT      ?? "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
} as const;
