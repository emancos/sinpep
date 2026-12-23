import React, { useState, useEffect } from 'react';
import { useForm, Controller, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
    useCreatePatient,
    usePatient,
    useUpdatePatient,
    checkPatientUnique,
} from '../../hooks/usePatients';
import { useHealthCenters, isUbsOrPsfHealthCenter } from '../../hooks/useHealthCenters';
import { useHealthAgents } from '../../hooks/useHealthAgents';
import { useAuthStore } from '../../store/useAuthStore';
import { toast } from 'sonner';
import { fetchAddressByCep } from '../../services/viacep';
import { formatDateBR } from '../../utils/brazilianFormatters';
import {
    buildPatientUpdatePayload,
    canEditPatient,
    isSolicitorRestrictedUser,
} from '../../utils/patientPermissions';
import {
    buildAddressString,
    createPatientSchema,
    DEFAULT_PATIENT_FORM_VALUES,
    editPatientSchema,
    extractDateInputValue,
    formatCEP,
    formatCNS,
    formatCPF,
    formatPhone,
    normalizePatientGender,
    parseAddressString,
    type PatientFormData,
    solicitorEditPatientSchema,
} from './patientFormUtils';
import {
    ArrowLeft,
    User,
    MapPin,
    Phone,
    Building,
    Check,
    Plus,
    Trash2,
    Loader2,
    Info,
    ChevronRight,
    ChevronLeft,
    Lock,
    ShieldAlert,
} from 'lucide-react';

interface PatientFormProps {
    mode: 'create' | 'edit';
}

const STEPS = [
    { number: 1, title: 'Identificação', description: 'Dados Demográficos', icon: User },
    { number: 2, title: 'Vínculo & Endereço', description: 'Unidade, ACS e Local', icon: Building },
    { number: 3, title: 'Contatos & Revisão', description: 'Telefones e Confirmação', icon: Phone },
];

export const PatientForm: React.FC<PatientFormProps> = ({ mode }) => {
    const isEdit = mode === 'edit';
    const { id } = useParams<{ id: string }>();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    const user = useAuthStore((state) => state.user);
    const activeProfile = useAuthStore((state) => state.activeProfile);
    const permissions = useAuthStore((state) => state.permissions);
    const token = useAuthStore((state) => state.token);

    const isSolicitorRestricted = isEdit && isSolicitorRestrictedUser(user, activeProfile, permissions);
    const redirectToRequest = !isEdit && searchParams.get('redirectToRequest') === 'true';

    const [step, setStep] = useState(isSolicitorRestricted ? 2 : 1);
    const [isLoadingCep, setIsLoadingCep] = useState(false);

    useEffect(() => {
        if (isSolicitorRestricted && step === 1) {
            setStep(2);
        }
    }, [isSolicitorRestricted, step]);

    const { data: patient, isLoading: loadingPatient, error: patientError } = usePatient(isEdit ? id || '' : '');
    const createPatientMutation = useCreatePatient();
    const updatePatientMutation = useUpdatePatient();
    const isSubmitting = isEdit ? updatePatientMutation.isPending : createPatientMutation.isPending;

    const { data: healthCentersData, isLoading: loadingCenters } = useHealthCenters({
        page: 1,
        limit: 200,
        sortBy: 'name',
        sortOrder: 'asc',
    });

    const schema = isEdit
        ? isSolicitorRestricted
            ? solicitorEditPatientSchema
            : editPatientSchema
        : createPatientSchema;

    const {
        control,
        handleSubmit,
        trigger,
        watch,
        setValue,
        clearErrors,
        setError,
        reset,
        formState: { errors },
    } = useForm<PatientFormData>({
        resolver: zodResolver(schema as any),
        mode: 'onChange',
        defaultValues: DEFAULT_PATIENT_FORM_VALUES,
    });

    const { fields, append, remove } = useFieldArray({ control, name: 'phones' });

    const selectedHealthCenterId = watch('healthCenterId');
    const noPhoneValue = watch('noPhone');
    const watchPhones = watch('phones') || [];

    const territorialHealthCenters = (healthCentersData?.data || []).filter(
        (c) => isUbsOrPsfHealthCenter(c) || (isEdit && c.id === selectedHealthCenterId),
    );

    const { data: healthAgentsData, isLoading: loadingAgents } = useHealthAgents(
        {
            page: 1,
            limit: 200,
            sortBy: 'name',
            sortOrder: 'asc',
            healthCenterId: selectedHealthCenterId || undefined,
        },
        { enabled: Boolean(selectedHealthCenterId) },
    );

    const filteredAgents = healthAgentsData?.data || [];

    // Populate form in edit mode when patient is fetched
    useEffect(() => {
        if (isEdit && patient) {
            const parsedAddress = parseAddressString(patient.address);
            const isNoPhone = patient.phones.some((p) => p.phoneNumber === 'Contactar Agente de Saúde');
            const phones = isNoPhone
                ? [{ phoneNumber: '', isWhatsapp: false }]
                : patient.phones.map((p) => ({
                      phoneNumber: formatPhone(p.phoneNumber),
                      isWhatsapp: p.isWhatsapp,
                  }));

            reset({
                name: patient.name,
                cpf: formatCPF(patient.cpf),
                cns: patient.cns ? formatCNS(patient.cns) : '',
                birthDate: extractDateInputValue(patient.birthDate),
                gender: normalizePatientGender(patient.gender),
                healthCenterId: patient.healthCenterId,
                healthAgentId: patient.healthAgentId || '',
                noPhone: isNoPhone,
                phones,
                ...parsedAddress,
            });
        }
    }, [isEdit, patient, reset]);

    // Reset health agent when UBS changes in create mode
    useEffect(() => {
        if (!isEdit) {
            setValue('healthAgentId', '');
        }
    }, [isEdit, selectedHealthCenterId, setValue]);

    // Handle phone validation bypassing when checking "Contactar Agente de Saúde"
    useEffect(() => {
        if (noPhoneValue) {
            setValue('phones', []);
        } else if (fields.length === 0) {
            setValue('phones', [{ phoneNumber: '', isWhatsapp: false }]);
        }
    }, [noPhoneValue, setValue]);

    const handleUniqueFieldBlur = async (field: 'cpf' | 'cns', rawValue: string, expectedLength: number) => {
        const clean = rawValue.replace(/\D/g, '');
        if (clean.length !== expectedLength) return;

        try {
            const res = await checkPatientUnique(token as string, {
                [field]: clean,
                ...(isEdit && id ? { excludeId: id } : {}),
            });
            if (!res.isUnique) {
                if (redirectToRequest && res.patientId) {
                    toast.info('Paciente já cadastrado. Selecionando automaticamente...');
                    navigate(`/requests/create?patientId=${res.patientId}`);
                } else {
                    setError(field, { type: 'manual', message: res.message });
                }
            } else if (errors[field]?.type === 'manual') {
                clearErrors(field);
            }
        } catch (error) {
            console.error(`Error checking ${field.toUpperCase()}`, error);
        }
    };

    const handleCepBlur = async (cepValue: string) => {
        const cleanCep = cepValue.replace(/\D/g, '');
        if (!cleanCep) return;

        if (cleanCep.length !== 8) {
            toast.warning('Formato de CEP inválido.');
            return;
        }

        setIsLoadingCep(true);
        setValue('street', 'Buscando...');
        setValue('neighborhood', 'Buscando...');
        setValue('city', 'Buscando...');
        setValue('state', '...');

        try {
            const address = await fetchAddressByCep(cleanCep);
            setValue('street', address.logradouro);
            setValue('neighborhood', address.bairro);
            setValue('city', address.localidade);
            setValue('state', address.uf);
            setValue('ibgeCode', address.ibge);
            clearErrors(['street', 'neighborhood', 'city', 'state']);
        } catch (error: any) {
            setValue('street', '');
            setValue('neighborhood', '');
            setValue('city', '');
            setValue('state', 'PB');
            setValue('ibgeCode', '');
            toast.error(
                error?.message === 'CEP não encontrado'
                    ? 'CEP não encontrado.'
                    : 'Erro ao consultar o CEP. Tente preencher manualmente.',
            );
        } finally {
            setIsLoadingCep(false);
        }
    };

    const handleNextStep = async () => {
        let fieldsToValidate: (keyof PatientFormData)[] = [];
        if (step === 1) {
            fieldsToValidate = ['name', 'cpf', 'cns', 'birthDate', 'gender'];
        } else if (step === 2) {
            fieldsToValidate = [
                'healthCenterId',
                'healthAgentId',
                'zipCode',
                'street',
                'number',
                'complement',
                'neighborhood',
                'city',
                'state',
            ];
        }

        const isStepValid = await trigger(fieldsToValidate);
        if (isStepValid) {
            setStep((prev) => prev + 1);
        }
    };

    const onSubmit = (data: PatientFormData) => {
        const addressString = buildAddressString(data);
        const resolvedPhones = data.noPhone
            ? [{ phoneNumber: 'Contactar Agente de Saúde', isWhatsapp: false }]
            : data.phones || [];

        if (isEdit) {
            if (!id) return;
            const fullPayload = {
                name: data.name,
                cpf: data.cpf.replace(/\D/g, ''),
                cns: data.cns ? data.cns.replace(/\D/g, '') : undefined,
                birthDate: data.birthDate ? new Date(data.birthDate).toISOString() : '',
                gender: data.gender,
                healthCenterId: data.healthCenterId,
                healthAgentId: data.healthAgentId || null,
                address: addressString || undefined,
                phones: resolvedPhones,
            };

            const payload = buildPatientUpdatePayload(isSolicitorRestricted, fullPayload);
            updatePatientMutation.mutate(
                { id, data: payload },
                {
                    onSuccess: () => {
                        toast.success('Cadastro do paciente atualizado com sucesso!');
                        navigate('/patients');
                    },
                    onError: (err: any) => {
                        console.error(err);
                        toast.error(err?.response?.data?.message || 'Ocorreu um erro ao atualizar o paciente.');
                    },
                },
            );
            return;
        }

        createPatientMutation.mutate(
            {
                name: data.name,
                cpf: data.cpf.replace(/\D/g, ''),
                cns: data.cns ? data.cns.replace(/\D/g, '') : undefined,
                birthDate: new Date(data.birthDate).toISOString(),
                gender: data.gender,
                healthCenterId: data.healthCenterId,
                healthAgentId: data.healthAgentId || undefined,
                address: addressString || undefined,
                phones: resolvedPhones,
            },
            {
                onSuccess: (newPatient) => {
                    toast.success('Paciente cadastrado com sucesso!');
                    if (redirectToRequest && newPatient?.id) {
                        navigate(`/requests/create?patientId=${newPatient.id}`);
                    } else {
                        navigate('/patients');
                    }
                },
                onError: (err) => {
                    console.error(err);
                    toast.error('Ocorreu um erro ao cadastrar o paciente.');
                },
            },
        );
    };

    if (isEdit && loadingPatient) {
        return (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
                <Loader2 className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                    Carregando dados do paciente...
                </span>
            </div>
        );
    }

    if (isEdit && (patientError || !patient)) {
        return (
            <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
                <Info className="w-12 h-12 text-rose-700 dark:text-rose-500" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Paciente não encontrado</h2>
                <button
                    onClick={() => navigate('/patients')}
                    className="mt-2 px-4 py-2 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:text-slate-900 rounded-md text-sm cursor-pointer shadow-md"
                >
                    Voltar para a Lista
                </button>
            </div>
        );
    }

    if (isEdit && patient && !canEditPatient(user, activeProfile, permissions, patient.healthCenterId)) {
        return (
            <div className="max-w-xl mx-auto flex flex-col items-center justify-center py-20 text-center gap-3">
                <ShieldAlert className="w-12 h-12 text-amber-600 dark:text-amber-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Edição não permitida para esta Unidade de Saúde
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                    Como <strong>Solicitante (UBS)</strong>, você visualiza todos os pacientes do município, mas só pode alterar Vínculo, Endereço e Contatos de pacientes vinculados às suas unidades.
                </p>
                <div className="flex items-center gap-2 mt-2">
                    <button
                        onClick={() => navigate(`/patients/${patient.id}`)}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium cursor-pointer"
                    >
                        Ver Ficha do Paciente
                    </button>
                    <button
                        onClick={() => navigate('/patients')}
                        className="px-4 py-2 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-md text-sm cursor-pointer"
                    >
                        Voltar para a Lista
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-3xl mx-auto space-y-6">
            {/* Header Banner */}
            <div className="flex items-center gap-4">
                <button
                    type="button"
                    onClick={() => navigate('/patients')}
                    className="flex items-center justify-center w-10 h-10 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 transition-all cursor-pointer shadow-md"
                >
                    <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                        {isEdit ? 'Editar Paciente' : 'Novo Paciente'}
                    </h1>
                    {isEdit && patient ? (
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5 font-mono text-xs">
                            ID: {patient.id}
                        </p>
                    ) : (
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5 text-sm">
                            Cadastre um novo cidadão no prontuário eletrônico municipal.
                        </p>
                    )}
                </div>
            </div>

            {isSolicitorRestricted && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                        Para o perfil <strong>Solicitante (UBS)</strong>, apenas as etapas{' '}
                        <strong>Vínculo &amp; Endereço</strong> e <strong>Contatos Telefônicos</strong> estão liberadas para edição. Os dados de identificação permanecem protegidos.
                    </span>
                </div>
            )}

            {/* Progress Tracker */}
            <div className="grid grid-cols-3 gap-4 bg-white shadow-md dark:bg-slate-900/40 border border-slate-900 rounded-md p-4 backdrop-blur-md">
                {STEPS.map((s) => {
                    const Icon = s.icon;
                    const isLockedStep = isSolicitorRestricted && s.number === 1;
                    const isCompleted = !isLockedStep && step > s.number;
                    const isActive = step === s.number;

                    return (
                        <div
                            key={s.number}
                            className={`flex items-center gap-3 p-2.5 rounded-md transition-all duration-300 ${
                                isLockedStep
                                    ? 'text-slate-400 opacity-75'
                                    : isActive
                                      ? 'bg-blue-100 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 text-slate-900 dark:text-white'
                                      : isCompleted
                                        ? 'text-teal-600 dark:text-teal-400'
                                        : 'text-slate-500'
                            }`}
                        >
                            <div
                                className={`w-9 h-9 rounded-md flex items-center justify-center font-bold text-sm shrink-0 ${
                                    isLockedStep
                                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                                        : isActive
                                          ? 'bg-blue-500 text-white'
                                          : isCompleted
                                            ? 'bg-teal-500/20 text-teal-600 dark:text-teal-400'
                                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                                }`}
                            >
                                {isLockedStep ? (
                                    <Lock className="w-4 h-4" />
                                ) : isCompleted ? (
                                    <Check className="w-4.5 h-4.5" />
                                ) : (
                                    <Icon className="w-4.5 h-4.5" />
                                )}
                            </div>
                            <div className="hidden sm:block min-w-0">
                                <span className="block text-[10px] font-semibold uppercase tracking-wider opacity-60">
                                    {s.title}
                                </span>
                                <span className="block text-xs font-medium truncate mt-0.5">
                                    {isLockedStep ? 'Somente leitura' : s.description}
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Form Card */}
            <form
                onSubmit={handleSubmit(onSubmit)}
                className="bg-white shadow-md dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-md p-6 backdrop-blur-md space-y-6"
            >
                {/* STEP 1: Demographic data */}
                {step === 1 && (
                    <div className="space-y-4">
                        <div>
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                                Dados de Identificação
                            </h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                {isSolicitorRestricted
                                    ? 'Visualização somente leitura. O perfil Solicitante (UBS) só pode editar Vínculo & Endereço e Contatos Telefônicos.'
                                    : 'Preencha os dados pessoais fundamentais do paciente.'}
                            </p>
                        </div>

                        {isSolicitorRestricted && (
                            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                                Os campos de identificação do paciente são bloqueados para edição no perfil Solicitante (UBS). Utilize os passos 2 e 3 para atualizar vínculo, endereço ou telefones.
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                    Nome Completo
                                </label>
                                <Controller
                                    name="name"
                                    control={control}
                                    render={({ field }) => (
                                        <input
                                            {...field}
                                            type="text"
                                            disabled={isSolicitorRestricted}
                                            placeholder="Ex: João da Silva"
                                            className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-100 dark:disabled:bg-slate-900"
                                        />
                                    )}
                                />
                                {errors.name && (
                                    <p className="text-rose-700 dark:text-rose-500 text-xs">{errors.name.message}</p>
                                )}
                            </div>

                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                    CPF (Cadastro de Pessoa Física)
                                </label>
                                <Controller
                                    name="cpf"
                                    control={control}
                                    render={({ field }) => (
                                        <input
                                            {...field}
                                            type="text"
                                            disabled={isSolicitorRestricted}
                                            placeholder="Ex: 000.000.000-00"
                                            onChange={(e) => field.onChange(formatCPF(e.target.value))}
                                            onBlur={(e) => {
                                                field.onBlur();
                                                handleUniqueFieldBlur('cpf', e.target.value, 11);
                                            }}
                                            className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 font-mono disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-100 dark:disabled:bg-slate-900"
                                        />
                                    )}
                                />
                                {errors.cpf && (
                                    <p className="text-rose-700 dark:text-rose-500 text-xs">{errors.cpf.message}</p>
                                )}
                            </div>

                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                    CNS (Cartão Nacional de Saúde - Opcional)
                                </label>
                                <Controller
                                    name="cns"
                                    control={control}
                                    render={({ field }) => (
                                        <input
                                            {...field}
                                            type="text"
                                            disabled={isSolicitorRestricted}
                                            placeholder="Ex: 000000000000000"
                                            onChange={(e) => field.onChange(formatCNS(e.target.value))}
                                            onBlur={(e) => {
                                                field.onBlur();
                                                handleUniqueFieldBlur('cns', e.target.value, 15);
                                            }}
                                            className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 font-mono disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-100 dark:disabled:bg-slate-900"
                                        />
                                    )}
                                />
                                {errors.cns && (
                                    <p className="text-rose-700 dark:text-rose-500 text-xs">{errors.cns.message}</p>
                                )}
                            </div>

                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                    Data de Nascimento
                                </label>
                                <Controller
                                    name="birthDate"
                                    control={control}
                                    render={({ field }) => (
                                        <input
                                            {...field}
                                            type="date"
                                            disabled={isSolicitorRestricted}
                                            className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-100 dark:disabled:bg-slate-900"
                                        />
                                    )}
                                />
                                {errors.birthDate && (
                                    <p className="text-rose-700 dark:text-rose-500 text-xs">
                                        {errors.birthDate.message}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1">
                                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                    Gênero
                                </label>
                                <Controller
                                    name="gender"
                                    control={control}
                                    render={({ field }) => (
                                        <select
                                            {...field}
                                            disabled={isSolicitorRestricted}
                                            className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-slate-100 dark:disabled:bg-slate-900"
                                        >
                                            <option value="">Selecione...</option>
                                            <option value="MASCULINO">Masculino</option>
                                            <option value="FEMININO">Feminino</option>
                                            <option value="OUTRO">Outro</option>
                                        </select>
                                    )}
                                />
                                {errors.gender && (
                                    <p className="text-rose-700 dark:text-rose-500 text-xs">{errors.gender.message}</p>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 2: Health Link & Optional Address */}
                {step === 2 && (
                    <div className="space-y-6">
                        <div className="space-y-4">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                                    Vínculo de Saúde Territorial
                                </h2>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Vincule o paciente a uma Unidade e Agente de Saúde.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        UBS (Unidade Básica de Saúde)
                                    </label>
                                    <Controller
                                        name="healthCenterId"
                                        control={control}
                                        render={({ field }) => (
                                            <select
                                                {...field}
                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                            >
                                                <option value="">Selecione a UBS...</option>
                                                {loadingCenters ? (
                                                    <option>Carregando unidades...</option>
                                                ) : (
                                                    territorialHealthCenters.map((c) => (
                                                        <option key={c.id} value={c.id}>
                                                            {c.name} {c.cnes ? `(CNES: ${c.cnes})` : ''}
                                                        </option>
                                                    ))
                                                )}
                                            </select>
                                        )}
                                    />
                                    {errors.healthCenterId && (
                                        <p className="text-rose-700 dark:text-rose-500 text-xs">
                                            {errors.healthCenterId.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        ACS (Agente Comunitário de Saúde - Opcional)
                                    </label>
                                    <Controller
                                        name="healthAgentId"
                                        control={control}
                                        render={({ field }) => (
                                            <select
                                                {...field}
                                                disabled={!selectedHealthCenterId}
                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                            >
                                                <option value="">
                                                    {!selectedHealthCenterId
                                                        ? 'Selecione primeiro uma UBS'
                                                        : 'Selecione o Agente...'}
                                                </option>
                                                {loadingAgents ? (
                                                    <option>Carregando agentes...</option>
                                                ) : (
                                                    filteredAgents.map((a) => (
                                                        <option key={a.id} value={a.id}>
                                                            {a.name} {a.microArea ? `(M.Área: ${a.microArea})` : ''}
                                                        </option>
                                                    ))
                                                )}
                                            </select>
                                        )}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-4 pt-4 border-t border-slate-300 dark:border-slate-800/40">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                    <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                    <span>Endereço do Paciente (Opcional)</span>
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Preencha as informações do endereço residencial do paciente.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div className="space-y-1 sm:col-span-1">
                                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        CEP
                                    </label>
                                    <Controller
                                        name="zipCode"
                                        control={control}
                                        render={({ field }) => (
                                            <input
                                                {...field}
                                                type="text"
                                                placeholder="Ex: 58000-000"
                                                onChange={(e) => field.onChange(formatCEP(e.target.value))}
                                                onBlur={(e) => {
                                                    field.onBlur();
                                                    handleCepBlur(e.target.value);
                                                }}
                                                disabled={isLoadingCep}
                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed font-mono"
                                            />
                                        )}
                                    />
                                    {errors.zipCode && (
                                        <p className="text-rose-700 dark:text-rose-500 text-xs">
                                            {errors.zipCode.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1 sm:col-span-2">
                                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        Logradouro (Rua, Avenida, Travessa)
                                    </label>
                                    <Controller
                                        name="street"
                                        control={control}
                                        render={({ field }) => (
                                            <input
                                                {...field}
                                                type="text"
                                                placeholder="Ex: Rua das Palmeiras"
                                                disabled={isLoadingCep}
                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 disabled:opacity-50"
                                            />
                                        )}
                                    />
                                    {errors.street && (
                                        <p className="text-rose-700 dark:text-rose-500 text-xs">
                                            {errors.street.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        Número
                                    </label>
                                    <Controller
                                        name="number"
                                        control={control}
                                        render={({ field }) => (
                                            <input
                                                {...field}
                                                type="text"
                                                placeholder="Ex: 123"
                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                            />
                                        )}
                                    />
                                    {errors.number && (
                                        <p className="text-rose-700 dark:text-rose-500 text-xs">
                                            {errors.number.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        Complemento
                                    </label>
                                    <Controller
                                        name="complement"
                                        control={control}
                                        render={({ field }) => (
                                            <input
                                                {...field}
                                                type="text"
                                                placeholder="Ex: Bloco B Apt 201"
                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                                            />
                                        )}
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        Bairro
                                    </label>
                                    <Controller
                                        name="neighborhood"
                                        control={control}
                                        render={({ field }) => (
                                            <input
                                                {...field}
                                                type="text"
                                                placeholder="Ex: Centro"
                                                disabled={isLoadingCep}
                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 disabled:opacity-50"
                                            />
                                        )}
                                    />
                                    {errors.neighborhood && (
                                        <p className="text-rose-700 dark:text-rose-500 text-xs">
                                            {errors.neighborhood.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1 sm:col-span-2">
                                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        Cidade
                                    </label>
                                    <Controller
                                        name="city"
                                        control={control}
                                        render={({ field }) => (
                                            <input
                                                {...field}
                                                type="text"
                                                placeholder="Ex: João Pessoa"
                                                disabled={isLoadingCep}
                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 disabled:opacity-50"
                                            />
                                        )}
                                    />
                                    {errors.city && (
                                        <p className="text-rose-700 dark:text-rose-500 text-xs">
                                            {errors.city.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                        Estado (UF)
                                    </label>
                                    <Controller
                                        name="state"
                                        control={control}
                                        render={({ field }) => (
                                            <input
                                                {...field}
                                                type="text"
                                                placeholder="Ex: PB"
                                                maxLength={2}
                                                disabled={isLoadingCep}
                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 uppercase font-mono disabled:opacity-50"
                                            />
                                        )}
                                    />
                                    {errors.state && (
                                        <p className="text-rose-700 dark:text-rose-500 text-xs">
                                            {errors.state.message}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 3: Contacts, review & submit */}
                {step === 3 && (
                    <div className="space-y-6">
                        <div className="space-y-4">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                                    Contatos Telefônicos
                                </h2>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Adicione contatos válidos ou indique necessidade de contato alternativo.
                                </p>
                            </div>

                            <div className="p-4 bg-white dark:bg-slate-950/40 border border-slate-200 dark:border-slate-850 rounded-md flex items-center justify-between">
                                <div className="space-y-0.5">
                                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 block">
                                        Paciente não possui telefone
                                    </span>
                                    <span className="text-xs text-slate-500 dark:text-slate-400 block">
                                        Utilizar a marcação &quot;Contactar Agente de Saúde&quot; para este paciente.
                                    </span>
                                </div>
                                <Controller
                                    name="noPhone"
                                    control={control}
                                    render={({ field }) => (
                                        <input
                                            type="checkbox"
                                            checked={field.value}
                                            onChange={(e) => field.onChange(e.target.checked)}
                                            className="w-5 h-5 accent-blue-500 bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-800 rounded-md cursor-pointer shadow-md"
                                        />
                                    )}
                                />
                            </div>

                            {!noPhoneValue && (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            Lista de Telefones
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => append({ phoneNumber: '', isWhatsapp: false })}
                                            className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 bg-blue-100 dark:bg-blue-500/10 hover:bg-blue-200 dark:hover:bg-blue-500/20 border border-blue-500/10 rounded-md cursor-pointer shadow-md transition-all"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>Adicionar Telefone</span>
                                        </button>
                                    </div>

                                    <div className="space-y-3">
                                        {fields.map((f, index) => (
                                            <div
                                                key={f.id}
                                                className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-white dark:bg-slate-950/20 p-3 border border-slate-200 dark:border-slate-850 rounded-md"
                                            >
                                                <div className="flex-1 w-full space-y-1">
                                                    <Controller
                                                        name={`phones.${index}.phoneNumber`}
                                                        control={control}
                                                        render={({ field }) => (
                                                            <input
                                                                {...field}
                                                                type="text"
                                                                placeholder="Ex: (83) 99999-9999"
                                                                onChange={(e) =>
                                                                    field.onChange(formatPhone(e.target.value))
                                                                }
                                                                className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-md text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 font-mono"
                                                            />
                                                        )}
                                                    />
                                                    {errors.phones?.[index]?.phoneNumber && (
                                                        <p className="text-rose-700 dark:text-rose-500 text-xs">
                                                            {errors.phones[index].phoneNumber.message}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-4 w-full sm:w-auto shrink-0 justify-between sm:justify-start">
                                                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 select-none cursor-pointer">
                                                        <Controller
                                                            name={`phones.${index}.isWhatsapp`}
                                                            control={control}
                                                            render={({ field }) => (
                                                                <input
                                                                    type="checkbox"
                                                                    checked={field.value}
                                                                    onChange={(e) => field.onChange(e.target.checked)}
                                                                    className="w-4 h-4 accent-emerald-500 rounded-md bg-white dark:bg-slate-950"
                                                                />
                                                            )}
                                                        />
                                                        <span>É WhatsApp</span>
                                                    </label>

                                                    <button
                                                        type="button"
                                                        onClick={() => remove(index)}
                                                        disabled={fields.length === 1}
                                                        className="p-2 text-rose-700 dark:text-rose-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                        title="Remover"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    {errors.phones && !Array.isArray(errors.phones) && (
                                        <p className="text-rose-700 dark:text-rose-500 text-xs">
                                            {errors.phones.message}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Complete Data Review */}
                        <div className="space-y-4 pt-4 border-t border-slate-300 dark:border-slate-800/40">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                                    Revisão dos Dados
                                </h2>
                                <p className="text-sm text-slate-500 dark:text-slate-400">
                                    Verifique com atenção todos os campos antes de confirmar o salvamento.
                                </p>
                            </div>

                            <div className="bg-white dark:bg-slate-950/40 border border-slate-200 dark:border-slate-850 rounded-md p-5 space-y-4 text-sm">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <span className="text-xs text-slate-500 block">Nome Completo</span>
                                        <span className="text-slate-700 dark:text-slate-200 font-semibold">
                                            {watch('name') || '-'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-xs text-slate-500 block">CPF</span>
                                        <span className="text-slate-700 dark:text-slate-200 font-mono font-semibold">
                                            {watch('cpf') || '-'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-xs text-slate-500 block">CNS</span>
                                        <span className="text-slate-700 dark:text-slate-200 font-mono">
                                            {watch('cns') || 'Não informado'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-xs text-slate-500 block">Data de Nascimento</span>
                                        <span className="text-slate-700 dark:text-slate-200">
                                            {watch('birthDate') ? formatDateBR(watch('birthDate')) : '-'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-xs text-slate-500 block">Gênero</span>
                                        <span className="text-slate-700 dark:text-slate-200 capitalize">
                                            {watch('gender')?.toLowerCase() || '-'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-xs text-slate-500 block">UBS</span>
                                        <span className="text-slate-700 dark:text-slate-200 font-semibold">
                                            {healthCentersData?.data.find((c) => c.id === selectedHealthCenterId)
                                                ?.name || '-'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-xs text-slate-500 block">ACS (Agente)</span>
                                        <span className="text-slate-700 dark:text-slate-200">
                                            {filteredAgents.find((a) => a.id === watch('healthAgentId'))?.name ||
                                                'Não vinculado'}
                                        </span>
                                    </div>
                                    <div className="sm:col-span-2">
                                        <span className="text-xs text-slate-500 block">Endereço Residencial</span>
                                        <span className="text-slate-700 dark:text-slate-200 break-words font-medium">
                                            {buildAddressString(watch()) || 'Não informado (Sem endereço)'}
                                        </span>
                                    </div>
                                    <div className="sm:col-span-2">
                                        <span className="text-xs text-slate-500 block">Contatos de Telefone</span>
                                        {noPhoneValue ? (
                                            <span className="inline-flex items-center gap-1.5 mt-1 text-amber-600 dark:text-amber-400 font-medium bg-amber-100 dark:bg-amber-500/10 px-2.5 py-0.5 border border-amber-200 dark:border-amber-500/20 rounded-md text-xs">
                                                <Info className="w-3.5 h-3.5" />
                                                <span>Contactar Agente de Saúde</span>
                                            </span>
                                        ) : (
                                            <div className="flex flex-wrap gap-2 mt-1">
                                                {watchPhones.map((p, idx) =>
                                                    p.phoneNumber ? (
                                                        <span
                                                            key={idx}
                                                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs rounded-md border ${
                                                                p.isWhatsapp
                                                                    ? 'bg-emerald-100 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                                                                    : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                                            }`}
                                                        >
                                                            <span>{p.phoneNumber}</span>
                                                            {p.isWhatsapp && (
                                                                <span className="text-[10px] font-bold tracking-tight bg-emerald-500/20 px-1 rounded-md">
                                                                    W
                                                                </span>
                                                            )}
                                                        </span>
                                                    ) : null,
                                                )}
                                                {watchPhones.filter((p) => p.phoneNumber).length === 0 && (
                                                    <span className="text-slate-500 italic">
                                                        Nenhum telefone adicionado
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Action Buttons */}
                <div className="flex justify-between pt-4 border-t border-slate-300 dark:border-slate-800/40">
                    {step > (isSolicitorRestricted ? 2 : 1) ? (
                        <button
                            key="prev-btn"
                            type="button"
                            onClick={() => setStep((prev) => prev - 1)}
                            className="flex items-center gap-1.5 px-4 py-2 border border-slate-300 hover:border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 rounded-md text-sm font-semibold transition-all cursor-pointer"
                        >
                            <ChevronLeft className="w-4 h-4" />
                            <span>Voltar</span>
                        </button>
                    ) : (
                        <div key="prev-placeholder" />
                    )}

                    {step < 3 ? (
                        <button
                            key="next-btn"
                            type="button"
                            onClick={handleNextStep}
                            className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-semibold shadow-md transition-all cursor-pointer"
                        >
                            <span>Avançar</span>
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    ) : (
                        <button
                            key="submit-btn"
                            type="submit"
                            disabled={isSubmitting}
                            className="flex items-center gap-2 px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-semibold shadow-md active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>Salvando...</span>
                                </>
                            ) : (
                                <>
                                    <Check className="w-4 h-4" />
                                    <span>Confirmar e Salvar</span>
                                </>
                            )}
                        </button>
                    )}
                </div>
            </form>
        </div>
    );
};
