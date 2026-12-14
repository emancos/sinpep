import { INestApplicationContext, Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient, type RedisClientType } from 'redis';
import type { ServerOptions } from 'socket.io';

export function resolveRedisUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const directUrl = env.REDIS_URL?.trim();
  if (directUrl) {
    return directUrl;
  }

  const host = env.REDIS_HOST?.trim();
  if (!host) {
    return null;
  }

  const port = env.REDIS_PORT?.trim() || '6379';
  const password = env.REDIS_PASSWORD?.trim();
  const authSegment = password ? `:${encodeURIComponent(password)}@` : '';
  return `redis://${authSegment}${host}:${port}`;
}

export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisIoAdapter.name);
  private adapterConstructor: ReturnType<typeof createAdapter> | null = null;
  private pubClient: RedisClientType | null = null;
  private subClient: RedisClientType | null = null;

  constructor(app: INestApplicationContext) {
    super(app);
  }

  async connectToRedis(): Promise<boolean> {
    const redisUrl = resolveRedisUrl();
    if (!redisUrl) {
      this.logger.log(
        'REDIS_URL não configurado — Socket.IO operando em modo memória (instância única).',
      );
      return false;
    }

    const prefix = process.env.REDIS_WS_PREFIX?.trim() || 'sinpep:ws';

    try {
      const pubClient: RedisClientType = createClient({
        url: redisUrl,
        socket: {
          connectTimeout: 5_000,
          reconnectStrategy: (retries) => Math.min(retries * 200, 3_000),
        },
      });
      const subClient: RedisClientType = pubClient.duplicate();

      pubClient.on('error', (err) => {
        this.logger.error(`Erro no Redis PubClient (Socket.IO): ${err.message}`);
      });
      subClient.on('error', (err) => {
        this.logger.error(`Erro no Redis SubClient (Socket.IO): ${err.message}`);
      });

      await Promise.all([pubClient.connect(), subClient.connect()]);

      this.pubClient = pubClient;
      this.subClient = subClient;
      this.adapterConstructor = createAdapter(pubClient, subClient, { key: prefix });

      this.logger.log(
        `RedisIoAdapter conectado com sucesso (prefixo "${prefix}") — WebSockets sincronizados entre réplicas.`,
      );
      return true;
    } catch (err: any) {
      this.logger.warn(
        `Não foi possível conectar ao Redis para Socket.IO (${err?.message || err}). Mantendo modo memória.`,
      );
      await this.disconnect().catch(() => undefined);
      return false;
    }
  }

  override createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, options);
    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }
    return server;
  }

  async disconnect(): Promise<void> {
    const clients = [this.subClient, this.pubClient].filter(Boolean) as RedisClientType[];
    this.subClient = null;
    this.pubClient = null;
    this.adapterConstructor = null;

    await Promise.allSettled(
      clients.map((client) => (client.isOpen ? client.quit() : Promise.resolve())),
    );
  }
}
