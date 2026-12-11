import axios from 'axios';
import api from './api';
import { useAuthStore } from '../store/useAuthStore';

export type EsusClientContext = 'import' | 'reception' | 'schedules' | 'general';

interface EphemeralEsusCredentials {
  apiUrl: string;
  authorization: string;
  expiresAt: number;
}

/**
 * Instância HTTP isolada para falar diretamente com o servidor do e-SUS Regulação.
 * NÃO utiliza interceptores do SINPeP (evita vazamento de JWT e evita logout indevido em 401 externo).
 */
const esusHttp = axios.create({
  timeout: 30000,
});

// Armazenamento estritamente efêmero em memória RAM (nunca em localStorage/sessionStorage/Zustand)
let cachedCredentials: EphemeralEsusCredentials | null = null;
let inFlightCredentialsPromise: Promise<EphemeralEsusCredentials> | null = null;

/**
 * Limpa imediatamente as credenciais efêmeras da memória RAM.
 */
export function clearEsusCredentialsCache(): void {
  cachedCredentials = null;
  inFlightCredentialsPromise = null;
}

// Limpa automaticamente as credenciais em RAM sempre que o usuário fizer logout ou a sessão expirar
useAuthStore.subscribe((state, prevState) => {
  if (prevState.token && !state.token) {
    clearEsusCredentialsCache();
  }
});

/**
 * Obtém credenciais efêmeras (TTL curto) a partir da API autenticada do SINPeP,
 * mantendo-as somente em RAM durante o intervalo de validade.
 */
export async function getEphemeralEsusCredentials(
  context: EsusClientContext = 'general',
  forceRefresh = false,
): Promise<EphemeralEsusCredentials> {
  const now = Date.now();
  const safetyMarginMs = 15_000;

  if (!forceRefresh && cachedCredentials && cachedCredentials.expiresAt > now + safetyMarginMs) {
    return cachedCredentials;
  }

  if (inFlightCredentialsPromise && !forceRefresh) {
    return inFlightCredentialsPromise;
  }

  inFlightCredentialsPromise = api
    .post<{ apiUrl: string; authorization: string; expiresInMs?: number }>(
      '/regulation/esus-import/client-credentials',
      { context },
    )
    .then((res) => {
      const ttl = typeof res.data?.expiresInMs === 'number' && res.data.expiresInMs > 0
        ? res.data.expiresInMs
        : 5 * 60 * 1000;

      const creds: EphemeralEsusCredentials = {
        apiUrl: res.data.apiUrl,
        authorization: res.data.authorization,
        expiresAt: Date.now() + ttl,
      };
      cachedCredentials = creds;
      return creds;
    })
    .finally(() => {
      inFlightCredentialsPromise = null;
    });

  return inFlightCredentialsPromise;
}

/**
 * Executa uma consulta OpenSearch diretamente do navegador do operador ao e-SUS Regulação,
 * contornando bloqueios de IP de nuvem/VPS no DATASUS.
 */
export async function queryEsusOpenSearch<T = any>(
  queryBody: Record<string, any>,
  context: EsusClientContext = 'general',
  options?: { timeout?: number },
): Promise<T> {
  const execute = async (forceRefresh: boolean) => {
    const creds = await getEphemeralEsusCredentials(context, forceRefresh);
    const res = await esusHttp.post<T>(creds.apiUrl, queryBody, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: creds.authorization,
      },
      timeout: options?.timeout ?? 30000,
    });
    return res.data;
  };

  try {
    return await execute(false);
  } catch (err: any) {
    // Se o servidor remoto responder 401/403, limpa RAM e tenta renovar uma única vez
    const status = err?.response?.status;
    if (status === 401 || status === 403) {
      clearEsusCredentialsCache();
      return execute(true);
    }
    throw err;
  }
}
