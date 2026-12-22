import api from './api';

export interface Room {
  id: string;
  name: string;
  number: string;
  sector?: string | null;
  floor?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  isOccupied?: boolean;
  currentAllocation?: RoomAllocation | null;
}

export interface RoomAllocation {
  id: string;
  roomId: string;
  specialtyName: string;
  date: string;
  allocatedBy?: string | null;
  createdAt: string;
  updatedAt: string;
  room?: Room;
}

const authHeaders = (token?: string) =>
  token ? { Authorization: `Bearer ${token}` } : undefined;

export const getRooms = async (
  params?: { search?: string; date?: string; activeOnly?: boolean },
  token?: string
): Promise<Room[]> => {
  const response = await api.get('/rooms', {
    params: {
      ...params,
      activeOnly: params?.activeOnly ? 'true' : undefined,
    },
    headers: authHeaders(token),
  });
  return response.data;
};

export const getRoom = async (id: string, token?: string): Promise<Room> => {
  const response = await api.get(`/rooms/${id}`, {
    headers: authHeaders(token),
  });
  return response.data;
};

export const createRoom = async (
  data: { name: string; number: string; sector?: string | null; floor?: string | null; isActive?: boolean },
  token?: string
): Promise<Room> => {
  const response = await api.post('/rooms', data, {
    headers: authHeaders(token),
  });
  return response.data;
};

export const updateRoom = async (
  id: string,
  data: Partial<{ name: string; number: string; sector?: string | null; floor?: string | null; isActive?: boolean }>,
  token?: string
): Promise<Room> => {
  const response = await api.patch(`/rooms/${id}`, data, {
    headers: authHeaders(token),
  });
  return response.data;
};

export const toggleRoomActive = async (id: string, token?: string): Promise<Room> => {
  const response = await api.patch(`/rooms/${id}/toggle-active`, {}, {
    headers: authHeaders(token),
  });
  return response.data;
};

export const deleteRoom = async (id: string, token?: string): Promise<Room> => {
  const response = await api.delete(`/rooms/${id}`, {
    headers: authHeaders(token),
  });
  return response.data;
};

export const getRoomAllocations = async (date: string, token?: string): Promise<RoomAllocation[]> => {
  const response = await api.get('/rooms/allocations', {
    params: { date },
    headers: authHeaders(token),
  });
  return response.data;
};

export const getSpecialtyRoomAllocation = async (
  specialtyName: string,
  date: string,
  token?: string
): Promise<RoomAllocation | null> => {
  const response = await api.get('/rooms/allocation-for-specialty', {
    params: { specialtyName, date },
    headers: authHeaders(token),
  });
  return response.data;
};

export const allocateRoom = async (
  payload: { roomId: string; specialtyName: string; date: string },
  token?: string
): Promise<RoomAllocation> => {
  const response = await api.post('/rooms/allocate', payload, {
    headers: authHeaders(token),
  });
  return response.data;
};

export const deallocateRoom = async (
  payload: { specialtyName: string; date: string },
  token?: string
): Promise<{ success: boolean; message: string }> => {
  const response = await api.post('/rooms/deallocate', payload, {
    headers: authHeaders(token),
  });
  return response.data;
};
