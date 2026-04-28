// Freighter wallet integration hook
// Handles connect, disconnect, and public key retrieval.

import { useState, useCallback, useEffect } from "react";
import {
  isConnected,
  getAddress,
  requestAccess,
  signTransaction,
} from "@stellar/freighter-api";
import { NETWORK_PASSPHRASE } from "../config";

export interface WalletState {
  connected: boolean;
  publicKey: string | null;
  connecting: boolean;
  error: string | null;
}

export function useWallet() {
  const [state, setState] = useState<WalletState>({
    connected: false,
    publicKey: null,
    connecting: false,
    error: null,
  });

  // Check if already connected on mount
  useEffect(() => {
    (async () => {
      try {
        const { isConnected: connected } = await isConnected();
        if (connected) {
          const { address } = await getAddress();
          if (address) {
            setState(s => ({ ...s, connected: true, publicKey: address }));
          }
        }
      } catch {
        // Freighter not installed — silently ignore
      }
    })();
  }, []);

  const connect = useCallback(async () => {
    setState(s => ({ ...s, connecting: true, error: null }));
    try {
      const { isConnected: connected } = await isConnected();
      if (!connected) {
        setState(s => ({
          ...s,
          connecting: false,
          error: "Freighter wallet not found. Please install the extension.",
        }));
        return;
      }
      // Request access (prompts user if not already allowed)
      const { address, error: accessError } = await requestAccess();
      if (accessError) {
        setState(s => ({ ...s, connecting: false, error: accessError }));
        return;
      }
      setState({ connected: true, publicKey: address, connecting: false, error: null });
    } catch (err: unknown) {
      setState(s => ({
        ...s,
        connecting: false,
        error: err instanceof Error ? err.message : "Failed to connect wallet",
      }));
    }
  }, []);

  const disconnect = useCallback(() => {
    setState({ connected: false, publicKey: null, connecting: false, error: null });
  }, []);

  const sign = useCallback(
    async (xdrStr: string): Promise<string> => {
      const result = await signTransaction(xdrStr, {
        networkPassphrase: NETWORK_PASSPHRASE,
      });
      if (result.error) throw new Error(result.error);
      return result.signedTxXdr;
    },
    []
  );

  return { ...state, connect, disconnect, sign };
}
