import { Entity } from '../../../shared-kernel/Entity';
import { DomainError, ValidationError } from '../../../shared-kernel/Errors';

export type UserStatusType = 'ACTIVE' | 'PENDING_DELETION' | 'DELETED';

export interface UserProps {
  email: string;
  passwordHash: string;
  displayName: string;
  status: UserStatusType;
  biometricsEnabled: boolean;
  emailVerifiedAt: Date | null;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
}

export class User extends Entity<UserProps> {
  private constructor(id: string, props: UserProps) {
    super(id, props);
  }

  public static reconstitute(id: string, props: UserProps): User {
    return new User(id, props);
  }

  public get email(): string {
    return this.props.email;
  }
  public get status(): UserStatusType {
    return this.props.status;
  }
  public get isActive(): boolean {
    return this.props.status === 'ACTIVE';
  }
  public get isEmailVerified(): boolean {
    return this.props.emailVerifiedAt !== null;
  }

  public verifyEmail(at: Date = new Date()): void {
    if (!this.isActive) {
      throw new DomainError('Usuario no activo', 'ACCOUNT_INACTIVE');
    }
    this.props.emailVerifiedAt = at;
  }

  public registerFailedLogin(now: Date = new Date(), maxAttempts = 5, lockMinutes = 15): boolean {
    this.props.failedLoginAttempts += 1;
    if (this.props.failedLoginAttempts >= maxAttempts) {
      this.props.lockedUntil = new Date(now.getTime() + lockMinutes * 60 * 1000);
      return true;
    }
    return false;
  }

  public resetLoginLockout(): void {
    this.props.failedLoginAttempts = 0;
    this.props.lockedUntil = null;
  }

  public isLocked(now: Date = new Date()): boolean {
    return this.props.lockedUntil !== null && this.props.lockedUntil > now;
  }

  public changeDisplayName(name: string): void {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      throw new ValidationError('Nombre requerido', 'INVALID_DISPLAY_NAME');
    }
    this.props.displayName = trimmed;
  }
}
