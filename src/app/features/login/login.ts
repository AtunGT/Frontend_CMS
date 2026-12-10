import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DEMO_USERS, ROLE_LABELS } from '../../core/demo-users';
import { IconComponent } from '../../shared/icons';

/** Pantalla 01 · Inicio de sesión (simulado en la consola). */
@Component({
  selector: 'app-login',
  imports: [FormsModule, IconComponent],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Ruta a la que se vuelve después de entrar (?next=). */
  readonly next = input<string>();

  protected readonly demoUsers = DEMO_USERS;
  protected readonly roleLabels = ROLE_LABELS;
  protected email = '';
  protected password = '';
  protected readonly error = signal('');

  protected fill(email: string, password: string): void {
    this.email = email;
    this.password = password;
    this.error.set('');
  }

  protected submit(): void {
    if (!this.auth.login(this.email, this.password)) {
      this.error.set('El correo o la contraseña no coinciden con un usuario de prueba.');
      return;
    }
    const target = this.next();
    this.router.navigateByUrl(target && target.startsWith('/') ? target : '/panel');
  }
}
