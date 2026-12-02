# Documentación Integral del Proyecto: Sistema de Gestión Deportiva (sistema SAAS)

Este documento centraliza la planificación, arquitectura, diseño de base de datos y guías de desarrollo para el sistema integral de gestión de socios, control de acceso y turneros.

---

## 🏅 1. Planificación y Hoja de Ruta (Anexo Técnico)

El desarrollo del sistema se estructura en tres etapas incrementales para garantizar una adopción ordenada y una infraestructura estable.

### Resumen de Tiempos Estimados
| Etapa | Foco Principal | Plazo Estimado |
| :--- | :--- | :--- |
| **Etapa 1** | Núcleo del Sistema, Finanzas Base, Control QR y Turnero de Gimnasio. | 4 a 6 semanas |
| **Etapa 2** | Motor de Automatización de Cobranzas y Notificaciones Avanzadas. | 2 a 3 semanas |
| **Etapa 3** | Autogestión de Canchas (Fútbol/Vóley) e Integración de Pasarela de Pagos. | 3 semanas |

### Detalle de las Etapas

#### Etapa 1: Infraestructura Central, Finanzas Base y Acceso Terrestre
* **Padrón de Socios Digitalizado:** Base de datos para gestión de perfiles (DNI único, nombre, fecha de nacimiento, contacto y fotografía de validación). La edad se calcula dinámicamente en tiempo real.
* **Módulo Financiero Base:** Administración de cuotas obligatorias (Mensual Socio) y específicas de vóley (Federación y Canon Administrativo).
* **Control de Acceso por QR:** Validación cruzada en recepción en milisegundos. Al escanear, verifica cuota al día, federación paga y apto físico vigente, emitiendo alertas sonoras/visuales.
* **Turnero Interno de Gimnasio:** Control estricto de aforo limitado a un máximo de 20 personas en simultáneo y bloques fijos de permanencia de 80 minutos.

#### Etapa 2: Motor de Automatización de Cobranzas y Notificaciones
* **Procesos en Segundo Plano (Cron Jobs):** Rutinas automatizadas que analizan diariamente el padrón para detectar vencimientos de forma independiente.
* **Flujo de Comunicación Gradual por Mora:**
  * *Día 1 de Mora:* Notificación automática por correo electrónico del vencimiento.
  * *Día 10 de Mora:* Advertencia avanzada vía canales digitales (Mail/WhatsApp) para regularizar saldos.
  * *Día 20 de Mora:* Ejecución de bloqueo informático automático en la base de datos.

#### Etapa 3: Autogestión de Canchas e Integración del E-commerce
* **Grilla Web Interactiva Multideporte:** Panel público y administrativo de disponibilidad en tiempo real tanto para las canchas de fútbol como para la cancha de vóley.
* **Portal Autónomo para Usuarios:** Interfaz responsiva para seleccionar disciplina, ver turnos libres y reservar.
* **Pasarela de Pagos Online:** Integración de la API de Mercado Pago o Webhooks de confirmación bancaria inmediata.
* **Liberación por Inactividad:** Script que cancela automáticamente las pre-reservas que no registren pago acreditado dentro de una ventana de 15 minutos.

---

## 👥 2. Control de Accesos y Roles (Backend)

El sistema restringe las facultades operativas en el backend mediante un middleware de autenticación:

* **Administrador (ADMIN):** Tiene control total. Puede crear/editar socios, configurar parámetros y visualizar el estado de finanzas globales del club (gráficos, balances, sumatorias de ingresos).
* **Usuario Común (COMUN):** Solo tiene permitido gestionar la creación de socios y modificar/registrar pagos **únicamente cuando se realicen en efectivo**. Tiene bloqueada la manipulación o bypass de pasarelas de pago automáticas.

---

## 🗄️ 3. Modelo de Base de Datos

### Diagrama Entidad-Relación (Mermaid)

```mermaid
erDiagram
    USUARIOS ||--o{ HISTORIAL_PAGOS : "registra_efectivo"
    SOCIOS ||--o{ SOCIO_DISCIPLINAS : "se_inscribe_en"
    SOCIOS ||--o{ CUOTAS : "tiene"
    SOCIOS ||--o{ HISTORIAL_INGRESOS : "registra"
    DISCIPLINAS ||--o{ SOCIO_DISCIPLINAS : "contiene"
    CUOTAS ||--o{ HISTORIAL_PAGOS : "genera"
    
    USUARIOS {
        int id PK
        string nombre
        string email UK
        string password_hash
        enum rol "ADMIN, COMUN"
    }

    SOCIOS {
        int id PK
        string numero_socio UK
        string nombre_apellido
        string dni UK
        date fecha_nacimiento
        string foto_url
        string qr_codigo UK
        string mail
        string telefono
        enum estado_dinamico "HABILITADO, SUSPENDIDO, DENEGADO"
    }

    DISCIPLINAS {
        int id PK
        string nombre "Voley, Newcom, Gimnasio"
    }

    SOCIO_DISCIPLINAS {
        int id PK
        int socio_id FK
        int disciplina_id FK
        enum rama "Masculino, Femenino, N/A"
        enum categoria "Sub 12 a Mayores A1/A2/A3"
        enum plan_gimnasio "2 veces, 3 veces, Pase libre"
    }

    CUOTAS {
        int id PK
        int socio_id FK
        enum tipo_cuota "Mensual Socio, Anual Federacion, Canon Admin"
        decimal monto
        enum estado "Pago, Adeudado"
        date fecha_vencimiento
    }

    HISTORIAL_PAGOS {
        int id PK
        int cuota_id FK
        decimal monto_pagado
        date fecha_pago
        enum metodo_pago "Efectivo, Mercado Pago, Transferencia"
        int usuario_id FK "NULL si es automatico"
    }

    HISTORIAL_INGRESOS {
        int id PK
        int socio_id FK
        datetime fecha_hora
        int disciplina_id FK
        enum metodo_acceso "QR, DNI, Numero de socio"
        enum resultado "Permitido, Denegado"
        string motivo
    }

    ALQUILER_CANCHAS {
        int id PK
        string nombre_cliente
        string dni_cliente
        enum tipo_cancha "Futbol, Padel"
        datetime fecha_hora
        decimal monto
    }

    ALQUILER_ESPACIOS {
        int id PK
        string institucion
        string responsable
        date fecha_inicio
        date fecha_fin
        string espacio_utilizado
        decimal monto
    }
```

### Diccionario de Datos Relacional

1. **`usuarios`**: Almacena el personal del club. Si `rol` es `COMUN`, los servicios bloquean rutas financieras.
2. **`socios`**: Datos maestros del socio. El campo `estado_dinamico` se calcula automáticamente:
   * **`HABILITADO`**: Días de atraso $\le$ 0. Acceso permitido.
   * **`SUSPENDIDO`**: 1 a 6 días de atraso. Acceso permitido con advertencia.
   * **`DENEGADO`**: $\ge$ 7 días de atraso. Acceso bloqueado.
3. **`socio_disciplinas`**: Configuración específica por deporte. Mapea la rama y categorías de Vóley (Sub 12 a Mayores A1/A2/A3), Newcom (Categoría única: Mayores) y los planes de Gimnasio (2 veces, 3 veces o pase libre).
4. **`historial_pagos`**: Si el `metodo_pago` es `Efectivo`, el campo `usuario_id` es obligatorio (auditoría). Si es `Mercado Pago`, se guarda como `NULL`.

---

## 📂 4. Estructura de Carpetas (Backend Python)

El servidor adopta una arquitectura desacoplada y limpia:

* `config/`: Conexión a la Base de Datos (`database.py`) y variables de entorno (`.env`, `settings.py`).
* `models/`: Clases del ORM (SQLAlchemy/SQLModel) que representan las tablas de la base de datos.
* `middlewares/`: Filtros de seguridad. Valida tokens JWT y restringe accesos según el rol (`ADMIN`/`COMUN`).
* `services/`: Lógica pesada del negocio (cálculo de estados dinámicos, control de aforo del gimnasio, validación de ingresos semanales).
* `controllers/`: Manejadores que reciben las peticiones HTTP (JSON enviados por el frontend en PHP) y llaman a los servicios.
* `routes/`: Definición de los endpoints de la API REST que consume el cliente.
* `utils/`: Módulos auxiliares de asistencia (Generador de cadenas y gráficos QR, hashing de contraseñas).

---

## 🛠️ 5. Desarrolladores

Guillermo Fernandez
---
Lautaro Ordoñez
---
