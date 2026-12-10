import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuthStore } from '../store/useAuthStore';

export interface UpdateProfileInput {
 name?: string;
 phone?: string;
 password?: string;
 avatarFile?: File;
 sisregUsername?: string;
 sisregPassword?: string;
}

export const useUpdateProfile = () => {
 const updateUser = useAuthStore((state) => state.updateUser);

 return useMutation({
 mutationFn: async (input: UpdateProfileInput) => {
 const formData = new FormData();
 if (input.name) formData.append('name', input.name);
 if (input.phone !== undefined) formData.append('phone', input.phone);
 if (input.password) formData.append('password', input.password);
 if (input.avatarFile) formData.append('avatar', input.avatarFile);
 if (input.sisregUsername !== undefined) formData.append('sisregUsername', input.sisregUsername);
 if (input.sisregPassword) formData.append('sisregPassword', input.sisregPassword);

 const response = await api.put('/users/profile', formData, {
 headers: {
 'Content-Type': 'multipart/form-data',
 },
 });
 return response.data;
 },
 onSuccess: (data) => {
 // Update local storage and zustand store with new user fields
 updateUser({
 name: data.name,
 phone: data.phone,
 avatar: data.avatar,
 sisregUsername: data.sisregUsername,
 });
 },
 });
};

export interface UserList {
  id: string;
  email: string;
  name: string;
  phone?: string;
  avatar?: string;
  isActive: boolean;
  isMunicipalRegulator?: boolean;
  createdAt: string;
  profile?: {
    id: string;
    name: string;
  };
  healthCenter?: {
    id: string;
    name: string;
    cnes?: string;
  };
  userProfiles?: Array<{
    id: string;
    profileId: string;
    isDefault: boolean;
    profile: { id: string; name: string };
  }>;
  userHealthCenters?: Array<{
    id: string;
    healthCenterId: string;
    isDefault: boolean;
    healthCenter: { id: string; name: string; cnes?: string };
  }>;
}

export const useUsers = () => {
 return import('@tanstack/react-query').then(({ useQuery: dynamicUseQuery }) => 
 dynamicUseQuery({
 queryKey: ['users'],
 queryFn: async () => {
 const { data } = await api.get('/users');
 return data as UserList[];
 },
 })
 );
};

export const useUsersQuery = (includeInactive: boolean = false) => {
 const token = useAuthStore((state) => state.token);
 return useQuery({
 queryKey: ['users', includeInactive],
 queryFn: async () => {
 const params = new URLSearchParams();
 if (includeInactive) params.append('includeInactive', 'true');
 
 const { data } = await api.get(`/users${params.toString() ? `?${params.toString()}` : ''}`);
 return data as UserList[];
 },
 enabled: !!token,
 });
};

export const useUser = (id?: string) => {
 const token = useAuthStore((state) => state.token);
 return useQuery({
 queryKey: ['users', id],
 queryFn: async () => {
 if (!id) return null;
 const { data } = await api.get(`/users/${id}`);
 return data;
 },
 enabled: !!token && !!id,
 });
};

export const usePermissions = () => {
 const token = useAuthStore((state) => state.token);
 return useQuery({
 queryKey: ['permissions'],
 queryFn: async () => {
 const { data } = await api.get('/permissions');
 return data as { id: string; name: string; description: string }[];
 },
 enabled: !!token,
 });
};

export const useProfiles = () => {
 const token = useAuthStore((state) => state.token);
 return useQuery({
 queryKey: ['profiles'],
 queryFn: async () => {
 const { data } = await api.get('/profiles');
 return data as { 
 id: string; 
 name: string; 
 description: string;
 profilePermissions: { permissionId: string, permission: { id: string, name: string } }[] 
 }[];
 },
 enabled: !!token,
 });
};

export const useCreateUser = () => {
 const queryClient = useQueryClient();

 return useMutation({
 mutationFn: async (userData: any) => {
 const { data } = await api.post('/users', userData);
 return data;
 },
 onSuccess: () => {
 queryClient.invalidateQueries({ queryKey: ['users'] });
 },
 });
};

export const useUpdateUser = () => {
 const queryClient = useQueryClient();

 return useMutation({
 mutationFn: async ({ id, ...userData }: { id: string } & any) => {
 const { data } = await api.put(`/users/${id}`, userData);
 return data;
 },
 onSuccess: (_, variables) => {
 queryClient.invalidateQueries({ queryKey: ['users'] });
 queryClient.invalidateQueries({ queryKey: ['users', variables.id] });
 },
 });
};

export const useDeleteUser = () => {
 const queryClient = useQueryClient();

 return useMutation({
 mutationFn: async (id: string) => {
 const { data } = await api.delete(`/users/${id}`);
 return data;
 },
 onSuccess: () => {
 queryClient.invalidateQueries({ queryKey: ['users'] });
 },
 });
};

export const useToggleUserActive = () => {
 const queryClient = useQueryClient();

 return useMutation({
 mutationFn: async (id: string) => {
 const { data } = await api.patch(`/users/${id}/toggle-active`, {});
 return data;
 },
 onSuccess: () => {
 queryClient.invalidateQueries({ queryKey: ['users'] });
 },
 });
};

