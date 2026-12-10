import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard, unsavedChangesGuard } from './core/guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Iniciar sesión · CMS Core',
    loadComponent: () => import('./features/login/login').then((m) => m.LoginPage),
  },
  {
    // El editor ocupa toda la ventana (vista dividida), sin menú lateral.
    path: 'documentos/:id',
    canActivate: [authGuard],
    canDeactivate: [unsavedChangesGuard],
    title: 'Editor · CMS Core',
    loadComponent: () => import('./features/editor/editor').then((m) => m.EditorPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'panel' },
      {
        path: 'panel',
        title: 'Panel · CMS Core',
        data: { breadcrumb: ['Consola', 'Panel'] },
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.DashboardPage),
      },
      {
        path: 'documentos',
        title: 'Documentos · CMS Core',
        data: { breadcrumb: ['Consola', 'Documentos'] },
        loadComponent: () => import('./features/documents/documents').then((m) => m.DocumentsPage),
      },
      {
        path: 'revisiones',
        title: 'Revisiones · CMS Core',
        data: {
          breadcrumb: ['Consola', 'Revisiones'],
          fixedStatus: 'EN_REVISION',
          heading: 'Revisiones',
          subheading: 'Documentos esperando o con dictamen del agente experto.',
        },
        loadComponent: () => import('./features/documents/documents').then((m) => m.DocumentsPage),
      },
      {
        path: 'metricas',
        title: 'Métricas · CMS Core',
        data: { breadcrumb: ['Consola', 'Métricas'] },
        loadComponent: () => import('./features/metrics/metrics').then((m) => m.MetricsPage),
      },
      {
        path: 'metricas/:id',
        title: 'Métricas · CMS Core',
        data: { breadcrumb: ['Consola', 'Métricas'] },
        loadComponent: () => import('./features/metrics/metrics').then((m) => m.MetricsPage),
      },
      {
        path: 'plantillas',
        canActivate: [adminGuard],
        title: 'Plantillas · CMS Core',
        data: { breadcrumb: ['Consola', 'Administración', 'Plantillas'] },
        loadComponent: () => import('./features/templates/templates').then((m) => m.TemplatesPage),
      },
      {
        path: 'usuarios',
        canActivate: [adminGuard],
        title: 'Usuarios y roles · CMS Core',
        data: { breadcrumb: ['Consola', 'Administración', 'Usuarios y roles'] },
        loadComponent: () => import('./features/users/users').then((m) => m.UsersPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
