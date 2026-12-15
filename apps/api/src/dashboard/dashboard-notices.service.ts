import { Injectable, Inject, ForbiddenException, NotFoundException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, and, or, sql, desc, gte } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import * as schema from '../database';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateNoticeDto } from './dto/create-notice.dto';
import { UpdateNoticeDto } from './dto/update-notice.dto';

const NOTICE_SELECT_FIELDS = {
  id: schema.dashboardNotices.id,
  title: schema.dashboardNotices.title,
  content: schema.dashboardNotices.content,
  type: schema.dashboardNotices.type,
  scope: schema.dashboardNotices.scope,
  healthCenterId: schema.dashboardNotices.healthCenterId,
  authorId: schema.dashboardNotices.authorId,
  isPinned: schema.dashboardNotices.isPinned,
  isActive: schema.dashboardNotices.isActive,
  expiresAt: schema.dashboardNotices.expiresAt,
  createdAt: schema.dashboardNotices.createdAt,
  updatedAt: schema.dashboardNotices.updatedAt,
  authorName: schema.users.name,
  authorAvatar: schema.users.avatar,
  healthCenterName: schema.healthCenters.name,
};

@Injectable()
export class DashboardNoticesService {
  constructor(
    @Inject('DATABASE_CONNECTION')
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  private isAdminUser(user: AuthenticatedUser): boolean {
    const profileName = user.activeProfileName || '';
    return Boolean(user.permissions?.includes('admin:access')) || profileName === 'Administrador';
  }

  /**
   * Retorna os avisos ativos para o usuário (Globais ou direcionados à sua Unidade)
   */
  async getNotices(user: AuthenticatedUser) {
    const healthCenterId = user.healthCenterId;

    return this.db
      .select(NOTICE_SELECT_FIELDS)
      .from(schema.dashboardNotices)
      .innerJoin(schema.users, eq(schema.dashboardNotices.authorId, schema.users.id))
      .leftJoin(schema.healthCenters, eq(schema.dashboardNotices.healthCenterId, schema.healthCenters.id))
      .where(
        and(
          eq(schema.dashboardNotices.isActive, true),
          or(
            sql`${schema.dashboardNotices.expiresAt} IS NULL`,
            gte(schema.dashboardNotices.expiresAt, new Date().toISOString()),
          ),
          healthCenterId
            ? or(
                eq(schema.dashboardNotices.scope, 'GLOBAL'),
                eq(schema.dashboardNotices.healthCenterId, healthCenterId),
              )
            : eq(schema.dashboardNotices.scope, 'GLOBAL'),
        ),
      )
      .orderBy(desc(schema.dashboardNotices.isPinned), desc(schema.dashboardNotices.createdAt));
  }

  /**
   * Criação de novo aviso (apenas Administradores e Coordenadores de Unidade)
   */
  async createNotice(user: AuthenticatedUser, dto: CreateNoticeDto) {
    const isAdmin = this.isAdminUser(user);
    const isCoordinator = (user.activeProfileName || '') === 'Coordenador de Unidade';

    if (!isAdmin && !isCoordinator) {
      throw new ForbiddenException('Apenas Administradores e Coordenadores de Unidade podem publicar avisos.');
    }

    let targetScope = dto.scope || 'GLOBAL';
    let targetHealthCenterId = dto.healthCenterId || null;

    if (!isAdmin && isCoordinator) {
      if (!user.healthCenterId) {
        throw new ForbiddenException('Coordenador deve estar vinculado a uma unidade de saúde para criar avisos.');
      }
      targetScope = 'HEALTH_CENTER';
      targetHealthCenterId = user.healthCenterId;
    }

    const id = randomUUID();
    const now = new Date().toISOString();

    await this.db.insert(schema.dashboardNotices).values({
      id,
      title: dto.title,
      content: dto.content,
      type: dto.type || 'INFO',
      scope: targetScope,
      healthCenterId: targetHealthCenterId,
      authorId: user.id,
      isPinned: dto.isPinned ?? false,
      isActive: true,
      expiresAt: dto.expiresAt || null,
      createdAt: now,
      updatedAt: now,
    });

    return this.findOneNotice(id);
  }

  /**
   * Atualização de aviso
   */
  async updateNotice(user: AuthenticatedUser, id: string, dto: UpdateNoticeDto) {
    const notice = await this.findOneNotice(id);
    const isAdmin = this.isAdminUser(user);
    const isAuthor = notice.authorId === user.id;

    if (!isAdmin && !isAuthor) {
      throw new ForbiddenException('Você não tem permissão para editar este aviso.');
    }

    let nextScope: string | undefined = dto.scope;
    let nextHealthCenterId: string | null | undefined = dto.healthCenterId;
    if (!isAdmin) {
      if (dto.scope && dto.scope === 'GLOBAL') {
        throw new ForbiddenException('Apenas Administradores podem publicar avisos globais.');
      }
      if (dto.healthCenterId !== undefined && dto.healthCenterId !== user.healthCenterId) {
        throw new ForbiddenException('Você só pode vincular avisos à sua própria unidade de saúde.');
      }
      nextScope = notice.scope;
      nextHealthCenterId = notice.healthCenterId;
    }

    const now = new Date().toISOString();
    await this.db
      .update(schema.dashboardNotices)
      .set({
        ...(dto.title ? { title: dto.title } : {}),
        ...(dto.content ? { content: dto.content } : {}),
        ...(dto.type ? { type: dto.type } : {}),
        ...(nextScope ? { scope: nextScope } : {}),
        ...(nextHealthCenterId !== undefined ? { healthCenterId: nextHealthCenterId } : {}),
        ...(dto.isPinned !== undefined ? { isPinned: dto.isPinned } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.expiresAt !== undefined ? { expiresAt: dto.expiresAt } : {}),
        updatedAt: now,
      })
      .where(eq(schema.dashboardNotices.id, id));

    return this.findOneNotice(id);
  }

  /**
   * Remoção de aviso
   */
  async deleteNotice(user: AuthenticatedUser, id: string) {
    const notice = await this.findOneNotice(id);
    const isAdmin = this.isAdminUser(user);
    const isAuthor = notice.authorId === user.id;

    if (!isAdmin && !isAuthor) {
      throw new ForbiddenException('Você não tem permissão para remover este aviso.');
    }

    await this.db.delete(schema.dashboardNotices).where(eq(schema.dashboardNotices.id, id));
    return { success: true, message: 'Aviso removido com sucesso.' };
  }

  private async findOneNotice(id: string) {
    const [notice] = await this.db
      .select(NOTICE_SELECT_FIELDS)
      .from(schema.dashboardNotices)
      .innerJoin(schema.users, eq(schema.dashboardNotices.authorId, schema.users.id))
      .leftJoin(schema.healthCenters, eq(schema.dashboardNotices.healthCenterId, schema.healthCenters.id))
      .where(eq(schema.dashboardNotices.id, id));

    if (!notice) {
      throw new NotFoundException('Aviso não encontrado.');
    }

    return notice;
  }
}
