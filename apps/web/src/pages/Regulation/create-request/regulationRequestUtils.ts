export interface AnamnesisState {
  isHypertensive: boolean;
  isDiabetic: boolean;
  isSmoker: boolean;
  otherDiseases: string;
  isOncological: boolean;
  oncologicalStage: string;
  allergies: string;
  isPcd: boolean;
  pcdDescription: string;
  continuousMedications: string[];
  bloodPressure: string;
  glycemia: string;
  weight: string;
  height: string;
}

export const INITIAL_ANAMNESIS: AnamnesisState = {
  isHypertensive: false,
  isDiabetic: false,
  isSmoker: false,
  otherDiseases: '',
  isOncological: false,
  oncologicalStage: '',
  allergies: '',
  isPcd: false,
  pcdDescription: '',
  continuousMedications: [],
  bloodPressure: '',
  glycemia: '',
  weight: '',
  height: '',
};

export function calculateImc(weightStr?: string, heightStr?: string) {
  const w = parseFloat(weightStr?.replace(',', '.') || '0');
  const h = parseFloat(heightStr?.replace(',', '.') || '0');
  if (w > 0 && h > 0) {
    const imc = w / (h * h);
    let label = 'Normal';
    let color = 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200';
    if (imc < 18.5) {
      label = 'Abaixo do peso';
      color = 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border-blue-200';
    } else if (imc < 25) {
      label = 'Peso normal';
      color = 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200';
    } else if (imc < 30) {
      label = 'Sobrepeso';
      color = 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200';
    } else {
      label = 'Obesidade';
      color = 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-200';
    }
    return { imc: imc.toFixed(1), label, color };
  }
  return null;
}

export function isDiagnosticGroup(name: string): boolean {
  const upper = (name || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  if (
    upper.includes('INTERVENCIONISTA') ||
    upper.includes('CIRURG') ||
    upper.includes('ODONTO') ||
    upper.includes('QUIMIO') ||
    upper.includes('TERAPIA') ||
    upper.includes('CUIDADOS')
  ) {
    return false;
  }

  return (
    upper.includes('DIAGNOSTIC') ||
    upper.includes('EXAME') ||
    upper.includes('LABORATORI') ||
    upper.includes('ULTRASSO') ||
    upper.includes('TOMOGRAFIA') ||
    upper.includes('RESSONANCIA') ||
    upper.includes('MAMOGRAFIA') ||
    upper.includes('PATOLOGIA') ||
    upper.includes('CITOPATOLOGIA') ||
    upper.includes('ELETRONEUROMIOGRAFIA') ||
    upper.includes('MEDICINA NUCLEAR') ||
    upper.includes('RADIODIAGNOSTICO')
  );
}
