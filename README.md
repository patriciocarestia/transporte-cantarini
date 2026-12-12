# Transporte Cantarini

Sistema de gestión: quién nos debe (clientes) y a quién le debemos (proveedores).

Prototipo con datos de ejemplo guardados en el navegador (localStorage).

```bash
npm install
npm run dev      # http://localhost:5173
npm test
npm run build
```

- `src/domain`: reglas de negocio y sus pruebas
- `src/data`: único acceso a los datos (`repository.ts`) y datos de ejemplo
- `src/features`: diálogos (cargar comprobante, registrar cobro, anular)
- `src/pages`: pantallas
