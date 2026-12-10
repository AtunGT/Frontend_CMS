import { Injectable, computed, signal } from '@angular/core';
import { DEMO_USERS, DemoUser, Role } from './demo-users';

const STORAGE_KEY = 'cms-console.session';

export type SessionUser = Omit<DemoUser, 'password'>;

/**
 * Inicio de sesión simulado.
 *
 * cms-core-api solo valida una X-API-Key y no conoce usuarios ni roles, así que la consola decide
 * qué puede ver cada rol. Los usuarios de prueba están en demo-users.ts.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<SessionUser | null>(this.restore());
  readonly isAdmin = computed(() => this.user()?.role === 'ADMINISTRADOR');

  login(email: string, password: string): boolean {
    const found = DEMO_USERS.find(
      (candidate) => candidate.email.toLowerCase() === email.trim().toLowerCase() && candidate.password === password,
    );
    if (!found) {
      return false;
    }
    const { password: _ignored, ...user } = found;
    this.user.set(user);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    return true;
  }

  logout(): void {
    this.user.set(null);
    sessionStorage.removeItem(STORAGE_KEY);
  }

  hasRole(role: Role): boolean {
    const current = this.user();
    return !!current && (current.role === role || current.role === 'ADMINISTRADOR');
  }

  private restore(): SessionUser | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SessionUser) : null;
    } catch {
      return null;
    }
  }
}
