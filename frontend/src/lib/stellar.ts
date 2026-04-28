// Stellar / Soroban helper utilities
// Wraps contract invocations and transaction submission.

import {
  Contract,
  TransactionBuilder,
  BASE_FEE,
  nativeToScVal,
  Address,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { SOROBAN_RPC_URL, NETWORK_PASSPHRASE } from "../config";

const server = new rpc.Server(SOROBAN_RPC_URL, { allowHttp: false });

// ---------------------------------------------------------------------------
// Build and simulate a contract call transaction
// ---------------------------------------------------------------------------
export async function buildContractCall(
  contractId: string,
  method: string,
  args: xdr.ScVal[],
  sourcePublicKey: string
): Promise<string> {
  const account = await server.getAccount(sourcePublicKey);
  const contract = new Contract(contractId);

  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  // Simulate to get footprint
  const simResult = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simResult)) {
    throw new Error(`Simulation failed: ${simResult.error}`);
  }

  const preparedTx = rpc.assembleTransaction(tx, simResult).build();
  return preparedTx.toXDR();
}

// ---------------------------------------------------------------------------
// Submit a signed transaction and wait for confirmation
// ---------------------------------------------------------------------------
export async function submitTransaction(signedXdr: string): Promise<string> {
  const tx = TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE);
  const sendResult = await server.sendTransaction(tx);

  if (sendResult.status === "ERROR") {
    throw new Error(`Submit failed: ${JSON.stringify(sendResult.errorResult)}`);
  }

  // Poll for confirmation
  const hash = sendResult.hash;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const status = await server.getTransaction(hash);
    if (status.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return hash;
    }
    if (status.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new Error("Transaction failed on-chain");
    }
  }
  throw new Error("Transaction confirmation timeout");
}

// ---------------------------------------------------------------------------
// Simulate a read-only contract call and return the raw ScVal result.
// ---------------------------------------------------------------------------
export async function simulateContractCall(
  contractId: string,
  method: string,
  args: xdr.ScVal[]
): Promise<xdr.ScVal | null> {
  // Dummy funded testnet account used only for simulation (no auth needed)
  const DUMMY_KEY = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN";

  let account;
  try {
    account = await server.getAccount(DUMMY_KEY);
  } catch {
    account = {
      accountId: () => DUMMY_KEY,
      sequenceNumber: () => "0",
      incrementSequenceNumber: () => {},
    };
  }

  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(account as never, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`Simulation error: ${sim.error}`);
  }

  const success = sim as rpc.Api.SimulateTransactionSuccessResponse;
  return success.result?.retval ?? null;
}

// ---------------------------------------------------------------------------
// Convenience: address → ScVal
// ---------------------------------------------------------------------------
export function addressToScVal(address: string): xdr.ScVal {
  return new Address(address).toScVal();
}

// ---------------------------------------------------------------------------
// Convenience: number → i128 ScVal
// ---------------------------------------------------------------------------
export function i128ToScVal(value: bigint): xdr.ScVal {
  return nativeToScVal(value, { type: "i128" });
}

// ---------------------------------------------------------------------------
// Convenience: u64 → ScVal
// ---------------------------------------------------------------------------
export function u64ToScVal(value: bigint): xdr.ScVal {
  return nativeToScVal(value, { type: "u64" });
}

// ---------------------------------------------------------------------------
// Convenience: u32 → ScVal
// ---------------------------------------------------------------------------
export function u32ToScVal(value: number): xdr.ScVal {
  return nativeToScVal(value, { type: "u32" });
}
