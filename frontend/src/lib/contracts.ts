// Contract interaction helpers — one function per contract method

import { CONTRACT_ADDRESSES } from "../config";
import {
  buildContractCall,
  submitTransaction,
  addressToScVal,
  i128ToScVal,
  u64ToScVal,
  u32ToScVal,
  simulateContractCall,
} from "./stellar";
import { nativeToScVal } from "@stellar/stellar-sdk";

// ---------------------------------------------------------------------------
// Shared types (mirror on-chain structs)
// ---------------------------------------------------------------------------

export type JobStatus =
  | "Pending"
  | "Active"
  | "Submitted"
  | "Approved"
  | "Disputed"
  | "Resolved"
  | "TimedOut";

export interface Job {
  id: bigint;
  client: string;
  freelancer: string | null;
  amount: bigint;
  status: JobStatus;
  createdAt: number;
  descriptionHash: bigint;
  rating: number;
}

export interface Dispute {
  jobId: bigint;
  client: string;
  freelancer: string;
  escrowAmount: bigint;
  status: "Open" | "ResolvedForFreelancer" | "ResolvedForClient";
  openedAt: number;
  votesFreelancer: bigint;
  votesClient: bigint;
}

// ---------------------------------------------------------------------------
// Escrow contract — write functions
// ---------------------------------------------------------------------------

export async function createJob(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  amountXlm: number,
  descriptionHash: bigint
): Promise<string> {
  const amountStroops = BigInt(Math.round(amountXlm * 10_000_000));
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.escrow,
    "create_job",
    [
      addressToScVal(publicKey),
      i128ToScVal(amountStroops),
      u64ToScVal(descriptionHash),
    ],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

export async function acceptJob(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  jobId: bigint
): Promise<string> {
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.escrow,
    "accept_job",
    [addressToScVal(publicKey), u64ToScVal(jobId)],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

export async function submitWork(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  jobId: bigint
): Promise<string> {
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.escrow,
    "submit_work",
    [addressToScVal(publicKey), u64ToScVal(jobId)],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

export async function approveWork(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  jobId: bigint,
  rating: number
): Promise<string> {
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.escrow,
    "approve_work",
    [addressToScVal(publicKey), u64ToScVal(jobId), u32ToScVal(rating)],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

export async function rejectWork(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  jobId: bigint
): Promise<string> {
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.escrow,
    "reject_work",
    [addressToScVal(publicKey), u64ToScVal(jobId)],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

export async function finaliseDispute(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  jobId: bigint
): Promise<string> {
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.escrow,
    "finalise_dispute",
    [u64ToScVal(jobId)],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

export async function timeoutRelease(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  jobId: bigint
): Promise<string> {
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.escrow,
    "timeout_release",
    [u64ToScVal(jobId)],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

// ---------------------------------------------------------------------------
// Escrow contract — read functions
// ---------------------------------------------------------------------------

export async function getJob(jobId: bigint): Promise<Job | null> {
  try {
    const result = await simulateContractCall(
      CONTRACT_ADDRESSES.escrow,
      "get_job",
      [u64ToScVal(jobId)]
    );
    if (!result) return null;
    return parseJob(result);
  } catch {
    return null;
  }
}

export async function getJobCount(): Promise<number> {
  try {
    const result = await simulateContractCall(
      CONTRACT_ADDRESSES.escrow,
      "get_job_count",
      []
    );
    if (!result) return 0;
    return Number(result.u64() ?? 0);
  } catch {
    return 0;
  }
}

/** Fetch all jobs up to the current job count. */
export async function getAllJobs(): Promise<Job[]> {
  const count = await getJobCount();
  if (count === 0) return [];
  const results = await Promise.allSettled(
    Array.from({ length: count }, (_, i) => getJob(BigInt(i + 1)))
  );
  return results
    .filter((r): r is PromiseFulfilledResult<Job> => r.status === "fulfilled" && r.value !== null)
    .map(r => r.value);
}

// ---------------------------------------------------------------------------
// Dispute contract — write functions
// ---------------------------------------------------------------------------

export async function voteOnDispute(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  jobId: bigint,
  voteForFreelancer: boolean,
  stakeAmount: bigint
): Promise<string> {
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.dispute,
    "vote",
    [
      addressToScVal(publicKey),
      u64ToScVal(jobId),
      nativeToScVal(voteForFreelancer, { type: "bool" }),
      i128ToScVal(stakeAmount),
    ],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

export async function resolveDispute(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  jobId: bigint
): Promise<string> {
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.dispute,
    "resolve",
    [u64ToScVal(jobId)],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

export async function claimStake(
  sign: (xdr: string) => Promise<string>,
  publicKey: string,
  jobId: bigint
): Promise<string> {
  const xdr = await buildContractCall(
    CONTRACT_ADDRESSES.dispute,
    "claim_stake",
    [addressToScVal(publicKey), u64ToScVal(jobId)],
    publicKey
  );
  const signed = await sign(xdr);
  return submitTransaction(signed);
}

// ---------------------------------------------------------------------------
// Dispute contract — read functions
// ---------------------------------------------------------------------------

export async function getDispute(jobId: bigint): Promise<Dispute | null> {
  try {
    const result = await simulateContractCall(
      CONTRACT_ADDRESSES.dispute,
      "get_dispute",
      [u64ToScVal(jobId)]
    );
    if (!result) return null;
    return parseDispute(result);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Reputation contract — read functions
// ---------------------------------------------------------------------------

export async function getReputation(address: string): Promise<{
  totalJobs: number;
  successfulJobs: number;
  averageRating: number;
}> {
  try {
    const result = await simulateContractCall(
      CONTRACT_ADDRESSES.reputation,
      "get_reputation",
      [addressToScVal(address)]
    );
    if (!result) return { totalJobs: 0, successfulJobs: 0, averageRating: 0 };

    const map = result.map();
    if (!map) return { totalJobs: 0, successfulJobs: 0, averageRating: 0 };

    const get = (key: string) => {
      const entry = map.find(e => e.key().sym()?.toString() === key);
      return entry ? Number(entry.val().u32() ?? 0) : 0;
    };

    return {
      totalJobs: get("total_jobs"),
      successfulJobs: get("successful_jobs"),
      averageRating: get("average_rating"),
    };
  } catch {
    return { totalJobs: 0, successfulJobs: 0, averageRating: 0 };
  }
}

// ---------------------------------------------------------------------------
// Internal parsers — ScVal → typed objects
// ---------------------------------------------------------------------------

import { Address, type xdr } from "@stellar/stellar-sdk";

const STATUS_MAP: Record<number, JobStatus> = {
  0: "Pending",
  1: "Active",
  2: "Submitted",
  3: "Approved",
  4: "Disputed",
  5: "Resolved",
  6: "TimedOut",
};

function parseJob(val: xdr.ScVal): Job {
  const map = val.map() ?? [];
  const get = (key: string) => map.find(e => e.key().sym()?.toString() === key)?.val();

  const statusVal = get("status");
  const statusIdx = statusVal?.switch().value ?? 0;

  const freelancerEntry = get("freelancer");
  let freelancer: string | null = null;
  try {
    const inner = freelancerEntry?.vec()?.[0];
    if (inner) {
      freelancer = Address.fromScVal(inner).toString();
    }
  } catch { /* no freelancer */ }

  return {
    id: BigInt(get("job_id")?.u64()?.toString() ?? "0"),
    client: Address.fromScVal(get("client")!).toString(),
    freelancer,
    amount: BigInt(get("amount")?.i128()?.toString() ?? "0"),
    status: STATUS_MAP[statusIdx] ?? "Pending",
    createdAt: Number(get("created_at")?.u32() ?? 0),
    descriptionHash: BigInt(get("description_hash")?.u64()?.toString() ?? "0"),
    rating: Number(get("rating")?.u32() ?? 0),
  };
}

function parseDispute(val: xdr.ScVal): Dispute {
  const map = val.map() ?? [];
  const get = (key: string) => map.find(e => e.key().sym()?.toString() === key)?.val();

  const statusIdx = get("status")?.switch().value ?? 0;
  const statusMap: Record<number, Dispute["status"]> = {
    0: "Open",
    1: "ResolvedForFreelancer",
    2: "ResolvedForClient",
  };

  return {
    jobId: BigInt(get("job_id")?.u64()?.toString() ?? "0"),
    client: Address.fromScVal(get("client")!).toString(),
    freelancer: Address.fromScVal(get("freelancer")!).toString(),
    escrowAmount: BigInt(get("escrow_amount")?.i128()?.toString() ?? "0"),
    status: statusMap[statusIdx] ?? "Open",
    openedAt: Number(get("opened_at")?.u32() ?? 0),
    votesFreelancer: BigInt(get("votes_freelancer")?.i128()?.toString() ?? "0"),
    votesClient: BigInt(get("votes_client")?.i128()?.toString() ?? "0"),
  };
}
