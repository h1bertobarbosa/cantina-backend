import { UserRole } from '../user-role';

export interface UsersTable {
  id: string;
  account_id: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}
