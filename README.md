# AutoControl Uber

Aplicación privada para administrar alquileres de un vehículo por turnos, cobros, cuentas corrientes y gastos.

## Tecnologías
- React + Vite + TypeScript
- Supabase Auth y Postgres
- Vercel para publicación

## Funcionalidades
- Inicio de sesión del administrador (sin pantalla de registro).
- Alta y activación/desactivación de conductores.
- Registro de alquileres con cálculo de horas e importe.
- Registro de pagos y seguimiento de saldos por conductor.
- Registro de gastos por categoría.
- Resumen de ingresos devengados, cobros reales, gastos, deuda y resultado de caja.
- Informes exportables a CSV.

## Configuración local
Copiar `.env.example` a `.env.local` y completar:
```
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```
Luego ejecutar:
```bash
npm install
npm run dev
```

## Seguridad antes de producción
La app no permite crear cuentas desde la interfaz. Antes de publicar para uso real se debe desactivar el registro público en Supabase Auth, crear la cuenta del administrador y ajustar las políticas RLS para permitir acceso únicamente a esa identidad. No usar una clave `service_role` en el navegador.
