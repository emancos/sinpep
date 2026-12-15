export interface AuthenticatedUser {
  id: string;
  userId?: string;
  email: string;
  name: string;
  phone?: string | null;
  avatar?: string | null;
  profileId?: string | null;
  profileName?: string | null;
  activeProfileId?: string | null;
  activeProfileName?: string | null;
  healthCenterId?: string | null;
  activeHealthCenterId?: string | null;
  linkedHealthCenterIds?: string[];
  isMunicipalRegulator?: boolean;
  userHealthCenters?: Array<{
    healthCenterId?: string;
    healthCenter?: { id: string; name: string; cnes?: string | null };
  }>;
  permissions: string[];
}

export interface AuthenticatedRequest {
  user: AuthenticatedUser;
}
