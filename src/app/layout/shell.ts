import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { CONFIG } from '../core/config';
import { ROLE_LABELS } from '../core/demo-users';
import { ToastService } from '../core/toast.service';
import { IconComponent, IconName } from '../shared/icons';

interface NavItem {
  label: string;
  icon: IconName;
  link: string;
}

const CONTENT_NAV: NavItem[] = [
  { label: 'Panel', icon: 'layout', link: '/panel' },
  { label: 'Documentos', icon: 'file-text', link: '/documentos' },
  { label: 'Revisiones', icon: 'check-circle', link: '/revisiones' },
  { label: 'Métricas', icon: 'bar-chart', link: '/metricas' },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Plantillas', icon: 'layout', link: '/plantillas' },
  { label: 'Usuarios y roles', icon: 'users', link: '/usuarios' },
];

/** Menú lateral + barra superior (componentes "Sidebar" y "Top Bar" de los mockups). */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly toasts = inject(ToastService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly contentNav = CONTENT_NAV;
  protected readonly adminNav = ADMIN_NAV;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly breadcrumb = signal<string[]>([]);
  protected readonly apiOnline = signal<boolean | null>(null);
  protected readonly apiVersion = signal('');
  protected readonly bellOpen = signal(false);
  protected readonly search = signal('');

  ngOnInit(): void {
    this.updateBreadcrumb();
    const sub = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.updateBreadcrumb());
    this.destroyRef.onDestroy(() => sub.unsubscribe());

    this.checkHealth();
    const timer = setInterval(() => this.checkHealth(), CONFIG.healthIntervalMs);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected submitSearch(): void {
    const q = this.search().trim();
    this.router.navigate(['/documentos'], { queryParams: q ? { q } : {} });
  }

  protected toggleBell(): void {
    this.bellOpen.update((open) => !open);
    this.toasts.markRead();
  }

  protected logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  private updateBreadcrumb(): void {
    let current = this.route;
    while (current.firstChild) {
      current = current.firstChild;
    }
    this.breadcrumb.set((current.snapshot.data['breadcrumb'] as string[]) ?? ['Consola']);
    this.search.set(current.snapshot.queryParamMap.get('q') ?? '');
  }

  private async checkHealth(): Promise<void> {
    try {
      const health = await this.api.health();
      this.apiOnline.set(health.status === 'ok');
      this.apiVersion.set(health.version);
    } catch {
      this.apiOnline.set(false);
    }
  }
}
