/**
 * Usuarios de prueba del inicio de sesión simulado. No son cuentas reales: la API no tiene usuarios.
 * Para agregar otro, añade un objeto a la lista.
 */
export type Role = 'AUTOR' | 'ADMINISTRADOR';

export interface DemoUser {
  name: string;
  initials: string;
  email: string;
  password: string;
  role: Role;
}

export const DEMO_USERS: DemoUser[] = [
  {
    name: 'Laura Méndez',
    initials: 'LM',
    email: 'laura.mendez@cms.local',
    password: 'autora-demo',
    role: 'AUTOR',
  },
  {
    name: 'Diego Torres',
    initials: 'DT',
    email: 'diego.torres@cms.local',
    password: 'admin-demo',
    role: 'ADMINISTRADOR',
  },
];

export const ROLE_LABELS: Record<Role, string> = {
  AUTOR: 'Autora',
  ADMINISTRADOR: 'Administrador',
};

export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  AUTOR: [
    'Crear, editar y borrar borradores',
    'Pedir revisión al agente experto',
    'Publicar, archivar y consultar métricas',
  ],
  ADMINISTRADOR: [
    'Todo lo que puede un autor',
    'Crear, editar y eliminar plantillas',
    'Definir el contrato de metadatos y la plantilla predeterminada',
  ],
};
