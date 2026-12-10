import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { CONFIG } from '../../core/config';
import { DEMO_USERS, ROLE_LABELS, ROLE_PERMISSIONS, Role } from '../../core/demo-users';
import { IconComponent } from '../../shared/icons';

/** Usuarios y roles: solo lectura, porque el inicio de sesión es simulado en la consola. */
@Component({
  selector: 'app-users',
  imports: [IconComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div class="col">
          <h1 class="text-heading">Usuarios y roles</h1>
          <p class="text-small text-secondary">Quién entra a la consola y qué puede hacer cada rol.</p>
        </div>
      </div>

      <div class="notice">
        <app-icon name="info" />
        <div class="col" style="gap: 4px">
          <span class="notice-title">Inicio de sesión simulado</span>
          <span>
            cms-core-api no maneja usuarios: protege sus rutas con una sola llave (X-API-Key). Los roles se simulan en la
            consola con los usuarios de prueba de <span class="mono">src/app/core/demo-users.ts</span>.
          </span>
        </div>
      </div>

      <section class="card">
        <table class="table">
          <thead>
            <tr>
              <th>Usuario</th>
              <th>Correo</th>
              <th>Rol</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (user of users; track user.email) {
              <tr>
                <td>
                  <div class="row">
                    <span class="avatar">{{ user.initials }}</span>
                    <span class="text-strong">{{ user.name }}</span>
                  </div>
                </td>
                <td class="mono text-small">{{ user.email }}</td>
                <td>
                  <span class="tag" [class.tag-positive]="user.role === 'ADMINISTRADOR'" [class.tag-neutral]="user.role === 'AUTOR'">
                    {{ roleLabels[user.role] }}
                  </span>
                </td>
                <td class="text-small text-secondary">
                  @if (auth.user()?.email === user.email) {
                    Sesión actual
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </section>

      <div class="roles">
        @for (role of roles; track role) {
          <section class="card card-pad col">
            <div class="row">
              <app-icon [name]="role === 'ADMINISTRADOR' ? 'shield' : 'edit'" />
              <span class="text-subheading">{{ roleLabels[role] }}</span>
            </div>
            <ul>
              @for (permission of permissions[role]; track permission) {
                <li class="text-small">{{ permission }}</li>
              }
            </ul>
          </section>
        }
        <section class="card card-pad col">
          <div class="row">
            <app-icon name="globe" />
            <span class="text-subheading">Lector del sitio</span>
          </div>
          <ul>
            <li class="text-small">Lee lo publicado en el sitio estático ({{ host }})</li>
            <li class="text-small">No entra a la consola; sus visitas alimentan las métricas</li>
          </ul>
        </section>
      </div>
    </div>
  `,
  styles: `
    .avatar {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: var(--sds-radius-full);
      background: var(--sds-color-background-brand-default);
      color: var(--sds-color-text-brand-on-brand);
      font-size: 12px;
      font-weight: 600;
    }
    .roles {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--sds-space-400);
    }
    ul {
      margin: 0;
      padding-left: var(--sds-space-500);
      display: flex;
      flex-direction: column;
      gap: var(--sds-space-100);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersPage {
  protected readonly auth = inject(AuthService);
  protected readonly users = DEMO_USERS;
  protected readonly host = CONFIG.publicSiteHost;
  protected readonly roles: Role[] = ['AUTOR', 'ADMINISTRADOR'];
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly permissions = ROLE_PERMISSIONS;
}
