# Aprobaciones y catálogos

Las aprobaciones se gestionan desde TestBenchPlanner y se guardan en PostgreSQL.

| | Cómo queda |
|---|---|
| Dónde | 🔧 Configuration › Tools › **📋 Approval IDs**, o la 🔍 de la columna Approval ID de un ensayo |
| Quién | **Admin** da de alta y borra. **Admin** y **Lab User** pueden editar. Todos los roles pueden consultarlas. |
| Alta | **＋ New approval**: Requester name (obligatorio), Service details, Global status (Approved, Pending, Rejected, NA). El ID se deja vacío para usar el **siguiente libre** (el más alto + 1) o se escribe uno concreto si no existe |
| Cambio | ✎ en la fila. Si otra persona la ha cambiado desde que se abrió la lista, no se guarda y avisa: se recarga y se repite |
| Baja | 🗑 en la fila (pide confirmación). Los ensayos que usaban ese ID lo muestran como «no creado» |
| Efecto | Inmediato para todos: los colores de los Approval ID se actualizan solos |
| Registro | Cada alta, cambio y baja queda en `auditoria` (entidad `aprobacion`) con quién, cuándo, antes y después |
| Modo local | Sigue siendo de solo lectura (no aparece ningún botón de edición) |

API: `GET /api/v1/aprobaciones/gestion`
(`{editable}`), `POST /api/v1/aprobaciones` (alta), `PUT /api/v1/aprobaciones/{id}`
(cambio, con `anterior`), `POST /api/v1/aprobaciones/borrar` (`{id, anterior}`).
Datos no válidos o una aprobación cambiada por otra persona: 422 con el aviso.
Pruebas: `AprobacionesPostgresTest`.

**Áreas de bancos (D56)**, igual que las aprobaciones pero para un **Admin o un Lab
User** (D55): `GET /api/v1/areas/gestion` (`{editable, areas:[{code, name,
organization, order, benches}]}`), `POST /api/v1/areas` (`{name, organization}`;
`organization` null = *bench by bench*), `PUT /api/v1/areas/{code}` (`{name, order?,
anterior}`), `POST /api/v1/areas/borrar` (`{code, anterior}`; con bancos, 422).
Registro en `auditoria` (entidad `area`).
