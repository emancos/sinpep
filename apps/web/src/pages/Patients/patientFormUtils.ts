import * as zod from 'zod';

const phoneItemSchema = zod.object({
    phoneNumber: zod.string().min(8, 'Telefone muito curto'),
    isWhatsapp: zod.boolean(),
});

const addressFieldsSchema = {
    zipCode: zod.string().optional(),
    street: zod.string().optional(),
    number: zod.string().optional(),
    complement: zod.string().optional(),
    neighborhood: zod.string().optional(),
    city: zod.string().optional(),
    state: zod.string().optional(),
    ibgeCode: zod.string().optional(),
};

const basePatientFields = {
    name: zod.string().min(3, 'O nome deve ter no mínimo 3 caracteres'),
    cpf: zod.string().refine((val) => val.replace(/\D/g, '').length === 11, 'CPF inválido (deve conter 11 dígitos)'),
    cns: zod.string().optional().refine((val) => {
        if (!val) return true;
        return val.replace(/\D/g, '').length === 15;
    }, 'CNS deve conter exatamente 15 dígitos'),
    birthDate: zod.string().refine((val) => !isNaN(Date.parse(val)), 'Data de nascimento inválida'),
    gender: zod.string().min(1, 'Selecione o gênero'),
    healthCenterId: zod.string().uuid('Selecione uma UBS válida'),
    healthAgentId: zod.string().optional(),
    ...addressFieldsSchema,
    noPhone: zod.boolean(),
    phones: zod.array(phoneItemSchema).optional(),
};

const validatePhoneRule = (
    data: { noPhone: boolean; phones?: Array<{ phoneNumber: string; isWhatsapp: boolean }> },
    ctx: zod.RefinementCtx,
) => {
    if (!data.noPhone && (!data.phones || data.phones.length === 0)) {
        ctx.addIssue({
            code: zod.ZodIssueCode.custom,
            path: ['phones'],
            message: 'Adicione pelo menos um telefone ou marque a opção "Contactar Agente de Saúde"',
        });
    }
};

export const editPatientSchema = zod.object(basePatientFields).superRefine((data, ctx) => {
    validatePhoneRule(data, ctx);
});

export const createPatientSchema = zod.object(basePatientFields).superRefine((data, ctx) => {
    validatePhoneRule(data, ctx);

    if (data.zipCode && data.zipCode.trim() !== '') {
        if (!data.street || data.street.trim() === '') {
            ctx.addIssue({ code: zod.ZodIssueCode.custom, path: ['street'], message: 'Obrigatório com CEP' });
        }
        if (!data.number || data.number.trim() === '') {
            ctx.addIssue({ code: zod.ZodIssueCode.custom, path: ['number'], message: 'Obrigatório com CEP' });
        }
        if (!data.neighborhood || data.neighborhood.trim() === '') {
            ctx.addIssue({ code: zod.ZodIssueCode.custom, path: ['neighborhood'], message: 'Obrigatório com CEP' });
        }
        if (!data.city || data.city.trim() === '') {
            ctx.addIssue({ code: zod.ZodIssueCode.custom, path: ['city'], message: 'Obrigatório com CEP' });
        }
        if (!data.state || data.state.trim() === '') {
            ctx.addIssue({ code: zod.ZodIssueCode.custom, path: ['state'], message: 'Obrigatório com CEP' });
        }
    } else {
        const hasOtherFields =
            Boolean(data.street?.trim()) ||
            Boolean(data.number?.trim()) ||
            Boolean(data.complement?.trim()) ||
            Boolean(data.neighborhood?.trim()) ||
            Boolean(data.city?.trim()) ||
            Boolean(data.state?.trim());

        if (hasOtherFields) {
            ctx.addIssue({
                code: zod.ZodIssueCode.custom,
                path: ['zipCode'],
                message: 'Preencha o CEP ou deixe todo o endereço em branco',
            });
        }
    }
});

export const solicitorEditPatientSchema = zod.object({
    name: zod.string().optional().default(''),
    cpf: zod.string().optional().default(''),
    cns: zod.string().optional().default(''),
    birthDate: zod.string().optional().default(''),
    gender: zod.string().optional().default(''),
    healthCenterId: zod.string().uuid('Selecione uma UBS válida'),
    healthAgentId: zod.string().optional(),
    ...addressFieldsSchema,
    noPhone: zod.boolean(),
    phones: zod.array(phoneItemSchema).optional(),
}).superRefine((data, ctx) => {
    validatePhoneRule(data, ctx);
});

export type PatientFormData = zod.infer<typeof editPatientSchema>;

export const DEFAULT_PATIENT_FORM_VALUES: PatientFormData = {
    name: '',
    cpf: '',
    cns: '',
    birthDate: '',
    gender: '',
    healthCenterId: '',
    healthAgentId: '',
    zipCode: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: 'PB',
    ibgeCode: '',
    noPhone: false,
    phones: [{ phoneNumber: '', isWhatsapp: false }],
};

export const formatCPF = (cpf?: string | null) => {
    if (!cpf || cpf.toUpperCase().startsWith('SUS')) return '';
    const clean = cpf.replace(/\D/g, '').slice(0, 11);
    if (clean.length <= 3) return clean;
    if (clean.length <= 6) return `${clean.slice(0, 3)}.${clean.slice(3)}`;
    if (clean.length <= 9) return `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(6)}`;
    return `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(6, 9)}-${clean.slice(9, 11)}`;
};

export const formatCNS = (cns?: string | null) => {
    if (!cns) return '';
    const clean = cns.replace(/\D/g, '').slice(0, 15);
    if (clean.length <= 3) return clean;
    if (clean.length <= 7) return `${clean.slice(0, 3)} ${clean.slice(3)}`;
    if (clean.length <= 11) return `${clean.slice(0, 3)} ${clean.slice(3, 7)} ${clean.slice(7)}`;
    return `${clean.slice(0, 3)} ${clean.slice(3, 7)} ${clean.slice(7, 11)} ${clean.slice(11, 15)}`;
};

export const formatPhone = (phone: string) => {
    const clean = phone.replace(/\D/g, '').slice(0, 11);
    if (clean.length <= 2) return clean.length > 0 ? `(${clean}` : '';
    if (clean.length <= 6) return `(${clean.slice(0, 2)}) ${clean.slice(2)}`;
    if (clean.length <= 10) return `(${clean.slice(0, 2)}) ${clean.slice(2, 6)}-${clean.slice(6)}`;
    return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7, 11)}`;
};

export const formatCEP = (cep: string) => {
    const clean = cep.replace(/\D/g, '').slice(0, 8);
    if (clean.length <= 5) return clean;
    return `${clean.slice(0, 5)}-${clean.slice(5)}`;
};

export const normalizePatientGender = (gender?: string | null): string => {
    const clean = String(gender ?? '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
    if (!clean) return '';
    if (clean === 'M' || clean === 'MASCULINO' || clean === 'MASC' || clean === '1') return 'MASCULINO';
    if (clean === 'F' || clean === 'FEMININO' || clean === 'FEM' || clean === '2') return 'FEMININO';
    return 'OUTRO';
};

export const extractDateInputValue = (dateValue?: string | null): string => {
    const clean = String(dateValue ?? '').trim();
    if (!clean) return '';
    const isoMatch = clean.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const brMatch = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (brMatch) return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    return '';
};

export const parseAddressString = (addressString?: string | null) => {
    const defaultAddress = {
        zipCode: '',
        street: '',
        number: '',
        complement: '',
        neighborhood: '',
        city: '',
        state: 'PB',
        ibgeCode: '',
    };

    if (!addressString) return defaultAddress;

    try {
        // Fallback para endereços legados do importador e-SUS (separados por vírgula, sem " - ")
        if (
            !addressString.includes(' - ') &&
            (/\bCEP\s+\d{5}-?\d{3}\b/i.test(addressString) || /,\s*n[º°]\s*/i.test(addressString))
        ) {
            const tokens = addressString.split(',').map((t) => t.trim()).filter(Boolean);
            let zipCode = '';
            if (tokens.length > 0 && /^CEP[:\s]+/i.test(tokens[tokens.length - 1])) {
                zipCode = formatCEP(tokens.pop()!.replace(/^CEP[:\s]+/i, '').trim());
            }

            const street = tokens.shift() || '';
            let number = '';
            if (tokens.length > 0 && /^n[º°]\s*/i.test(tokens[0])) {
                number = tokens.shift()!.replace(/^n[º°]\s*/i, '').trim();
            }

            let neighborhood = '';
            let city = '';
            if (tokens.length >= 2) {
                city = tokens.pop()!;
                neighborhood = tokens.join(', ');
            } else if (tokens.length === 1) {
                neighborhood = tokens[0];
            }

            return { zipCode, street, number, complement: '', neighborhood, city, state: 'PB', ibgeCode: '' };
        }

        const parts = addressString
            .split(' - ')
            .map((p) => p.trim())
            .filter((p) => p && p.toLowerCase() !== 'undefined' && p !== 'CEP: undefined');
        let zipCode = '';
        let neighborhood = '';
        let city = '';
        let state = 'PB';
        let street = '';
        let number = '';
        let complement = '';

        const lastPart = parts[parts.length - 1];
        if (lastPart && /^CEP:/i.test(lastPart)) {
            zipCode = formatCEP(lastPart.replace(/^CEP:/i, '').trim());
            parts.pop();
        }

        const firstPart = parts[0];
        if (firstPart) {
            let remaining = firstPart;
            const compStart = remaining.indexOf('(');
            const compEnd = remaining.lastIndexOf(')');
            if (compStart !== -1 && compEnd !== -1 && compEnd > compStart) {
                complement = remaining.substring(compStart + 1, compEnd).trim();
                remaining = remaining.substring(0, compStart).trim();
            }

            const commaIndex = remaining.lastIndexOf(',');
            if (commaIndex !== -1) {
                number = remaining.substring(commaIndex + 1).trim();
                street = remaining.substring(0, commaIndex).trim();
            } else {
                street = remaining;
            }
            parts.shift();
        }

        if (parts.length === 2) {
            neighborhood = parts[0];
            const cityStatePart = parts[1];
            if (cityStatePart.includes('/')) {
                const [c, s] = cityStatePart.split('/');
                city = c.trim();
                state = s.trim();
            } else {
                city = cityStatePart;
            }
        } else if (parts.length === 1) {
            const cityStatePart = parts[0];
            if (cityStatePart.includes('/')) {
                const [c, s] = cityStatePart.split('/');
                city = c.trim();
                state = s.trim();
            } else {
                neighborhood = cityStatePart;
            }
        }

        return { zipCode, street, number, complement, neighborhood, city, state, ibgeCode: '' };
    } catch (error) {
        console.error('Error parsing address string:', error);
        return defaultAddress;
    }
};

export const buildAddressString = (data: Partial<PatientFormData>) => {
    const parts: string[] = [];
    if (data.street) {
        let streetPart = data.street.trim();
        if (data.number) streetPart += `, ${data.number.trim()}`;
        if (data.complement) streetPart += ` (${data.complement.trim()})`;
        parts.push(streetPart);
    }
    if (data.neighborhood) parts.push(data.neighborhood.trim());
    if (data.city) {
        let cityPart = data.city.trim();
        if (data.state) cityPart += `/${data.state.trim()}`;
        parts.push(cityPart);
    }
    if (data.zipCode) parts.push(`CEP: ${data.zipCode.trim()}`);
    return parts.join(' - ');
};
