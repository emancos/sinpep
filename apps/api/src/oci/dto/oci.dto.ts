import {
  IsString,
  IsOptional,
  IsUUID,
  IsIn,
  IsInt,
  Min,
  IsBoolean,
  MinLength,
} from 'class-validator';

export const OCI_EXECUTION_SCOPES = ['MUNICIPAL', 'REGIONAL_EXTERNA'] as const;
export const OCI_ITEM_STATUSES = [
  'PENDENTE',
  'AGENDADO',
  'REALIZADO',
  'NAO_APLICAVEL',
  'FALTA',
] as const;
export const OCI_OUTCOME_TYPES = [
  'ALTA_APS',
  'PROGRESSAO_OCI',
  'CIRURGICO',
  'PARAIBA_CONTRA_CANCER',
  'AMBULATORIO_ESPECIALIZADO',
  'OUTRO',
] as const;

export class UpdateOciDefinitionScopeDto {
  @IsIn(OCI_EXECUTION_SCOPES)
  defaultExecutionScope: 'MUNICIPAL' | 'REGIONAL_EXTERNA';

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateOciEpisodeDto {
  @IsUUID()
  patientId: string;

  @IsUUID()
  ociDefinitionId: string;

  @IsOptional()
  @IsUUID()
  requestingHealthCenterId?: string;

  @IsOptional()
  @IsUUID()
  executingHealthCenterId?: string;

  @IsOptional()
  @IsIn(OCI_EXECUTION_SCOPES)
  executionScope?: 'MUNICIPAL' | 'REGIONAL_EXTERNA';

  @IsOptional()
  @IsString()
  externalExecutingUnitName?: string;

  @IsOptional()
  @IsString()
  externalExecutingUnitCnes?: string;

  @IsOptional()
  @IsString()
  sisregKey?: string;

  @IsString()
  @MinLength(2)
  cid10Primary: string;

  @IsOptional()
  @IsString()
  cid10Secondary?: string;

  @IsOptional()
  @IsString()
  cid10Associated?: string;

  @IsString()
  @MinLength(3)
  clinicalHypothesis: string;

  @IsString()
  @MinLength(10)
  clinicalJustification: string;

  @IsOptional()
  @IsString()
  conservativeTreatmentNotes?: string;

  @IsOptional()
  @IsUUID()
  parentEpisodeId?: string;

  @IsOptional()
  @IsUUID()
  regulationRequestId?: string;
}

export class AuthorizeOciEpisodeDto {
  @IsOptional()
  @IsString()
  apacNumber?: string;

  @IsOptional()
  @IsString()
  sisregKey?: string;

  @IsOptional()
  @IsUUID()
  executingHealthCenterId?: string;

  @IsOptional()
  @IsString()
  externalExecutingUnitName?: string;

  @IsOptional()
  @IsString()
  externalExecutingUnitCnes?: string;

  @IsOptional()
  @IsString()
  startCompetency?: string; // AAAA-MM
}

export class UpdateOciEpisodeItemDto {
  @IsIn(OCI_ITEM_STATUSES)
  status: 'PENDENTE' | 'AGENDADO' | 'REALIZADO' | 'NAO_APLICAVEL' | 'FALTA';

  @IsOptional()
  @IsString()
  performedAt?: string;

  @IsOptional()
  @IsString()
  resultSummary?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}

export class ConcludeOciEpisodeDto {
  @IsIn(OCI_OUTCOME_TYPES)
  outcomeType:
    | 'ALTA_APS'
    | 'PROGRESSAO_OCI'
    | 'CIRURGICO'
    | 'PARAIBA_CONTRA_CANCER'
    | 'AMBULATORIO_ESPECIALIZADO'
    | 'OUTRO';

  @IsOptional()
  @IsString()
  outcomeDetails?: string;

  @IsOptional()
  @IsString()
  cid10Primary?: string;

  @IsString()
  @MinLength(5)
  counterReferralOrientations: string;

  @IsOptional()
  @IsString()
  returnConsultationDate?: string;

  @IsOptional()
  @IsUUID()
  nextOciDefinitionId?: string;

  @IsOptional()
  @IsBoolean()
  forceWithoutMandatory?: boolean;
}

export const OCI_KANBAN_STATUSES = [
  'SOLICITADA',
  'DEVOLVIDA',
  'AUTORIZADA',
  'EM_EXECUCAO',
  'AGUARDANDO_EXAMES',
  'AGUARDANDO_RETORNO',
  'CONCLUIDA',
  'PRONTA_FATURAMENTO',
  'FATURADA',
  'CANCELADA',
  'NEGADA',
] as const;

export class ScheduleOciItemDto {
  @IsOptional()
  @IsUUID()
  scheduleSlotId?: string;

  @IsOptional()
  @IsString()
  scheduledDate?: string; // YYYY-MM-DD

  @IsOptional()
  @IsString()
  scheduledTime?: string; // HH:mm

  @IsOptional()
  @IsString()
  executingUnitName?: string;

  @IsOptional()
  @IsString()
  preparationNotes?: string;
}

export class RecordOciAbsenceDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class TransitionOciStatusDto {
  @IsIn(OCI_KANBAN_STATUSES)
  status: (typeof OCI_KANBAN_STATUSES)[number];
}

export class BillOciApacDto {
  @IsOptional()
  @IsString()
  billingCompetency?: string; // AAAA-MM

  @IsOptional()
  @IsString()
  billingNotes?: string;
}

export class UpsertOciParTargetDto {
  @IsUUID()
  ociDefinitionId: string;

  @IsString()
  competency: string; // AAAA-MM

  @IsInt()
  @Min(0)
  plannedQuantity: number;

  @IsInt()
  @Min(0)
  offeredSlots: number;

  @IsOptional()
  @IsString()
  plannedBudget?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export const OCI_ATTACHMENT_CATEGORIES = [
  'LAUDO_EXAME',
  'SOLICITACAO',
  'APAC_ASSINADA',
  'CONTRARREFERENCIA',
  'DOCUMENTO_PACIENTE',
  'OUTRO',
] as const;

export class UpdateOciEpisodeDto {
  @IsOptional()
  @IsUUID()
  requestingHealthCenterId?: string;

  @IsOptional()
  @IsUUID()
  executingHealthCenterId?: string;

  @IsOptional()
  @IsIn(OCI_EXECUTION_SCOPES)
  executionScope?: 'MUNICIPAL' | 'REGIONAL_EXTERNA';

  @IsOptional()
  @IsString()
  externalExecutingUnitName?: string;

  @IsOptional()
  @IsString()
  externalExecutingUnitCnes?: string;

  @IsOptional()
  @IsString()
  sisregKey?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  cid10Primary?: string;

  @IsOptional()
  @IsString()
  cid10Secondary?: string;

  @IsOptional()
  @IsString()
  cid10Associated?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  clinicalHypothesis?: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  clinicalJustification?: string;

  @IsOptional()
  @IsString()
  conservativeTreatmentNotes?: string;

  @IsOptional()
  @IsString()
  apacNumber?: string;
}

export class UpsertOciAuthorizationDto {
  @IsOptional()
  @IsUUID()
  episodeItemId?: string;

  @IsOptional()
  @IsString()
  procedureLabel?: string;

  @IsOptional()
  @IsString()
  apacNumber?: string;

  @IsOptional()
  @IsString()
  sisregKey?: string;

  @IsOptional()
  @IsString()
  executingUnitName?: string;

  @IsOptional()
  @IsString()
  executingUnitCnes?: string;

  @IsOptional()
  @IsString()
  startCompetency?: string; // AAAA-MM

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class AssignOciApacNumberDto {
  @IsOptional()
  @IsString()
  apacNumber?: string;
}

export class UploadOciAttachmentDto {
  @IsOptional()
  @IsIn(OCI_ATTACHMENT_CATEGORIES)
  category?: (typeof OCI_ATTACHMENT_CATEGORIES)[number];

  @IsOptional()
  @IsString()
  description?: string;
}
