import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Volume2,
  VolumeX,
  DoorOpen,
  Star,
  Clock,
  Building2,
  Stethoscope,
  ArrowLeft,
  Tv,
  Users,
} from 'lucide-react';
import { getReceptionSchedule } from '../../services/reception';
import { getRoomAllocations } from '../../services/rooms';
import { useAuthStore } from '../../store/useAuthStore';
import { getActiveExecutingCnes } from '../../utils/executingUnit';
import { useSocket } from '../../contexts/SocketContext';

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.48);
    });
  } catch {
    // Ignore autoplay restrictions
  }
}

export const TvPanel: React.FC = () => {
  const token = useAuthStore((state) => state.token);
  const activeHealthCenter = useAuthStore((state) => state.activeHealthCenter);
  const cnes = getActiveExecutingCnes(activeHealthCenter);
  const today = new Date().toISOString().split('T')[0];

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [clock, setClock] = useState(() => new Date());
  const lastCalledKeyRef = useRef<string | null>(null);

  const queryClient = useQueryClient();
  const { socket } = useSocket();

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const { data: schedule } = useQuery({
    queryKey: ['tv-reception-schedule', today, cnes],
    queryFn: () => getReceptionSchedule(today, cnes, token!),
    enabled: !!token,
    refetchInterval: 4000,
    refetchIntervalInBackground: true,
  });

  const { data: allocations = [] } = useQuery({
    queryKey: ['tv-room-allocations', today],
    queryFn: () => getRoomAllocations(today, token!),
    enabled: !!token,
    refetchInterval: 10000,
  });

  useEffect(() => {
    if (!socket) return;
    const handleQueue = () => queryClient.invalidateQueries({ queryKey: ['tv-reception-schedule'] });
    const handleRooms = () => queryClient.invalidateQueries({ queryKey: ['tv-room-allocations'] });

    socket.on('queue_updated', handleQueue);
    socket.on('room_allocated', handleRooms);
    socket.on('room_deallocated', handleRooms);
    return () => {
      socket.off('queue_updated', handleQueue);
      socket.off('room_allocated', handleRooms);
      socket.off('room_deallocated', handleRooms);
    };
  }, [socket, queryClient]);

  const roomsBySpecialty = useMemo(() => {
    const map: Record<string, any> = {};
    allocations.forEach((a: any) => {
      if (a.specialtyName) {
        map[a.specialtyName.trim().toUpperCase()] = a.room;
      }
    });
    return map;
  }, [allocations]);

  const queuedPatients = useMemo(() => {
    return Object.entries(schedule || {})
      .flatMap(([specialty, patients]) =>
        (patients as any[])
          .filter((p: any) => p.isQueued)
          .map((p: any) => ({
            ...p,
            specialty,
            room: roomsBySpecialty[specialty.trim().toUpperCase()] || null,
          })),
      )
      .sort((a, b) => {
        if (a.queueStatus === 'AGUARDANDO' && b.queueStatus !== 'AGUARDANDO') return -1;
        if (a.queueStatus !== 'AGUARDANDO' && b.queueStatus === 'AGUARDANDO') return 1;
        const timeA = a.hrMarcacao || '23:59';
        const timeB = b.hrMarcacao || '23:59';
        if (timeA !== timeB) return timeA.localeCompare(timeB);
        return (a.attendanceOrder ?? a.queueOrder ?? 9999) - (b.attendanceOrder ?? b.queueOrder ?? 9999);
      });
  }, [schedule, roomsBySpecialty]);

  const currentPatient = queuedPatients.find((p) => p.queueStatus === 'AGUARDANDO') || queuedPatients[0] || null;
  const upcomingOrRecent = queuedPatients.filter((p) => p !== currentPatient).slice(0, 5);

  useEffect(() => {
    const key = currentPatient ? `${currentPatient.queueId || currentPatient.pacienteNome}` : null;
    if (key && lastCalledKeyRef.current && lastCalledKeyRef.current !== key && soundEnabled) {
      playSoftChime();
    }
    lastCalledKeyRef.current = key;
  }, [currentPatient, soundEnabled]);

  const unitName =
    activeHealthCenter?.name ||
    currentPatient?.noEstabelecimentoExecutante ||
    'Unidade Executante Municipal';

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col font-sans select-none">
      {/* Top Bar */}
      <header className="px-8 py-5 bg-[#002B5C] border-b border-blue-800/60 flex items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center">
            <Tv className="w-7 h-7 text-blue-300" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-blue-200 text-xs font-bold uppercase tracking-widest">
              <Building2 className="w-3.5 h-3.5" />
              <span>Painel de Chamada • SINPeP</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white">{unitName}</h1>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-3xl font-mono font-black tracking-wider text-white">
              {clock.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div className="text-xs text-blue-200 font-medium capitalize">
              {clock.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className="p-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 transition cursor-pointer"
            title={soundEnabled ? 'Silenciar alerta sonoro' : 'Ativar alerta sonoro'}
            aria-label={soundEnabled ? 'Silenciar alerta sonoro' : 'Ativar alerta sonoro'}
          >
            {soundEnabled ? <Volume2 className="w-5 h-5 text-emerald-300" /> : <VolumeX className="w-5 h-5 text-slate-400" />}
          </button>

          <Link
            to="/reception"
            className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 p-8">
        {/* Highlight Current Call */}
        <section className="lg:col-span-8 flex flex-col justify-center">
          {currentPatient ? (
            <div className="bg-gradient-to-br from-blue-900/80 via-slate-900 to-slate-900 border-2 border-blue-500/60 rounded-3xl p-10 shadow-2xl space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-sm font-black uppercase tracking-widest">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>Chamada Atual</span>
                </span>

                <div className="flex items-center gap-2">
                  {currentPatient.priority === 'PRIORITARIO' && (
                    <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/50 text-sm font-black uppercase">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                      <span>Atendimento Prioritário</span>
                    </span>
                  )}
                  <span className="px-3 py-1.5 rounded-full bg-white/10 text-blue-200 text-xs font-bold uppercase tracking-wider">
                    {currentPatient.source === 'SINPEP' ? 'SINPeP' : 'e-SUS'}
                  </span>
                </div>
              </div>

              <div>
                <p className="text-sm uppercase tracking-widest text-blue-300 font-bold mb-2">Paciente</p>
                <h2 className="text-4xl sm:text-6xl font-black tracking-tight text-white leading-tight break-words">
                  {currentPatient.pacienteNome}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 border-t border-white/10">
                <div className="p-6 rounded-2xl bg-blue-600/25 border border-blue-400/40">
                  <div className="flex items-center gap-2 text-blue-200 text-xs font-bold uppercase tracking-wider mb-1">
                    <DoorOpen className="w-4 h-4" />
                    <span>Consultório / Sala</span>
                  </div>
                  <div className="text-3xl sm:text-4xl font-black text-white">
                    {currentPatient.room
                      ? `Sala ${currentPatient.room.number}`
                      : 'Aguardando Sala'}
                  </div>
                  {currentPatient.room?.name && (
                    <div className="text-sm text-blue-200 mt-1">{currentPatient.room.name}</div>
                  )}
                </div>

                <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
                  <div className="flex items-center gap-2 text-slate-300 text-xs font-bold uppercase tracking-wider mb-1">
                    <Stethoscope className="w-4 h-4 text-emerald-400" />
                    <span>Especialidade / Profissional</span>
                  </div>
                  <div className="text-xl font-bold text-white line-clamp-1">
                    {currentPatient.specialty}
                  </div>
                  {currentPatient.noProfissionalExecutante && (
                    <div className="text-sm text-slate-300 mt-1 truncate">
                      {currentPatient.noProfissionalExecutante}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-16 text-center space-y-4">
              <Users className="w-16 h-16 text-slate-600 mx-auto" />
              <h2 className="text-3xl font-bold text-slate-200">Aguardando próxima chamada</h2>
              <p className="text-slate-400 text-base">
                Os pacientes enfileirados na Recepção aparecerão automaticamente neste painel em tempo real.
              </p>
            </div>
          )}
        </section>

        {/* Right Sidebar: Próximos / Histórico */}
        <aside className="lg:col-span-4 bg-slate-900/90 border border-slate-800 rounded-3xl p-6 flex flex-col">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
            <h3 className="text-lg font-extrabold tracking-tight text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-400" />
              <span>Próximos na Fila</span>
            </h3>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/20 text-blue-300">
              {queuedPatients.length} na fila
            </span>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto">
            {upcomingOrRecent.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-10">
                Nenhum outro paciente aguardando no momento.
              </p>
            ) : (
              upcomingOrRecent.map((p: any, idx: number) => (
                <div
                  key={p.queueId || idx}
                  className="p-4 rounded-2xl bg-slate-800/70 border border-slate-700/80 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-base text-white truncate">{p.pacienteNome}</div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">{p.specialty}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-black text-blue-300">
                      {p.room ? `Sala ${p.room.number}` : p.hrMarcacao || '--:--'}
                    </div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      {p.priority === 'PRIORITARIO' ? 'Prioritário' : 'Convencional'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </main>
    </div>
  );
};
