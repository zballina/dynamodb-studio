================================================================================
ARQUITECTURA Y PLAN TÉCNICO DEFINITIVO
DYNAMODB STUDIO MULTIPLATAFORMA
================================================================================

Stack:
- Tauri v2
- Rust
- React + TypeScript
- Zustand
- AG Grid
- Monaco Editor
- AWS SDK for Rust
- Vite
- Tailwind CSS

Objetivo:
Construir un IDE de escritorio multiplataforma para DynamoDB orientado a
productividad, inspección de arquitectura, consultas seguras, edición de datos,
control de capacidad y navegación eficiente de tablas.

Principio arquitectónico central:

    React UI
        |
    Typed IPC
        |
    Tauri Commands
        |
    Application Layer
        |
    Domain / Query Engine
        |
    AWS Infrastructure
        |
    AWS SDK / DynamoDB / STS


================================================================================
1. VISIÓN GENERAL DEL PRODUCTO
================================================================================

La aplicación será un entorno de desarrollo tipo IDE para DynamoDB.

Prioridades:

1. Seguridad de credenciales.
2. Consultas correctas y predecibles.
3. Evitar Scans accidentales y costos innecesarios.
4. Nunca descargar una tabla completa durante navegación normal.
5. Excelente experiencia de inspección de datos.
6. Navegación rápida entre tablas, índices y regiones.
7. Edición de datos segura.
8. Experiencia multiplataforma nativa.
9. Arquitectura preparada para crecer.
10. Explicar al usuario qué operación se ejecutará y por qué.


================================================================================
2. PRINCIPIO FUNDAMENTAL DE RECUPERACIÓN DE DATOS
================================================================================

REGLA ARQUITECTÓNICA OBLIGATORIA:

Toda operación Query o Scan ejecutada desde la interfaz gráfica DEBE tener
siempre un Limit explícito, finito y validado por Rust.

Nunca se permitirá desde la navegación normal:

    Query sin Limit
    Scan sin Limit
    Scan ilimitado
    Recuperación automática de todos los registros
    Scan completo al abrir una tabla


El usuario podrá configurar el tamaño de página, pero NO podrá eliminar el
límite.

Valores iniciales recomendados:

    10
    20
    50
    100
    250
    500

Default:

    50


================================================================================
3. DIFERENCIA ENTRE PAGE SCAN Y FULL SCAN
================================================================================

La aplicación tendrá dos conceptos completamente diferentes.


3.1 Query / Scan normal

Son operaciones de navegación.

Características:

- Limit obligatorio.
- Página finita.
- LastEvaluatedKey.
- Next / Previous mediante historial de cursores.
- Nunca descargan automáticamente toda la tabla.
- Pueden ejecutarse automáticamente al abrir una tabla.


Ejemplo:

    Scan
    Limit: 50

Resultado:

    Page 1
    50 items

    [Previous] [Next]


3.2 FullScan

Es una operación diferente.

Solo se utilizará para:

- Exportación completa.
- Migración.
- Análisis completo.
- Procesamiento masivo.
- Herramientas administrativas específicas.

Nunca se ejecutará automáticamente al:

- Abrir una tabla.
- Cambiar de tabla.
- Refrescar.
- Cambiar de región.
- Activar Auto-Run.
- Ejecutar una consulta normal.


FullScan requerirá una acción explícita del usuario y confirmación.


================================================================================
4. EXPERIENCIA PRINCIPAL DEL USUARIO
================================================================================

Flujo principal:

    AWS Profile
        |
        v
    Region
        |
        v
    Table
        |
        v
    Table Metadata
        |
        v
    Query / Filter
        |
        v
    Query Analysis
        |
        v
    Execution Plan
        |
        v
    DynamoDB
        |
        v
    Limited Page
        |
        v
    Results


================================================================================
5. PRIMER INICIO
================================================================================

Al iniciar:

- Descubrir perfiles AWS disponibles.
- Detectar ~/.aws/credentials.
- Detectar ~/.aws/config.
- Detectar configuraciones compatibles con AWS SDK.
- Mostrar perfiles disponibles.
- No copiar credenciales al frontend.
- No almacenar secretos en Zustand.
- No registrar secretos en logs.

Usuario selecciona:

    Profile
    Region

Después:

    Resolve credentials
        |
    Validate connection
        |
    List tables


================================================================================
6. AUTENTICACIÓN AWS
================================================================================

Soportar progresivamente:

- Shared credentials.
- AWS profiles.
- Environment credentials cuando corresponda.
- AWS IAM Identity Center / SSO.
- AssumeRole.
- MFA.
- Credential providers compatibles con AWS SDK.

La aplicación reutilizará las capacidades de AWS SDK siempre que sea posible.


Responsabilidades:

Profile Scanner:
- Descubrir perfiles.
- Mostrar metadata.
- No manejar directamente secretos.

Credential Layer:
- Resolver credenciales.
- Mantener credenciales únicamente en memoria.
- Renovar credenciales temporales.
- Detectar expiración.
- Gestionar errores.


Estados:

    Disconnected
        |
    DiscoveringProfiles
        |
    ProfileSelected
        |
    ResolvingCredentials
        |
    +---------------------------+
    |                           |
    Success                     InteractiveRequired
                                |
                         +------+------+
                         |             |
                        SSO            MFA
                         |             |
                         +------+------+
                                |
                              Retry
                                |
                              Success


================================================================================
7. REGIÓN Y CONEXIONES
================================================================================

Una conexión lógica estará compuesta por:

    Profile
    Region
    Credential Context
    Optional Assumed Role


Ejemplo:

    production / us-east-1
    production / eu-west-1
    staging / us-east-1


El selector de región será independiente por conexión.


================================================================================
8. MODELO DE SEGURIDAD
================================================================================

Frontend:

- Nunca recibe AccessKey.
- Nunca recibe SecretKey.
- Nunca recibe SessionToken.
- Nunca almacena credenciales.
- Zustand no contiene credenciales.

IPC:

- No transmitir credenciales salvo que sea estrictamente necesario.
- Validar todos los argumentos del frontend.

Rust:

- Credenciales únicamente en memoria.
- Nunca serializar credenciales accidentalmente.
- Nunca incluir credenciales en errores.

Logs:

Nunca registrar:

    AccessKeyId
    SecretAccessKey
    SessionToken
    Authorization
    MFA tokens
    Credential contents


Filesystem:

- Permisos mínimos de Tauri.
- No acceso arbitrario al filesystem.
- Utilizar APIs de diálogo para import/export.
- Restringir paths y capacidades.

Tauri:

- Capabilities explícitas.
- Least privilege.
- CSP configurada.
- Plugins mínimos.


================================================================================
9. ARQUITECTURA DE CAPAS
================================================================================

src-tauri/src/

    domain/
        connection.rs
        table.rs
        index.rs
        item.rs
        query.rs
        execution_plan.rs
        operation.rs
        error.rs

    application/
        connection_service.rs
        table_service.rs
        query_service.rs
        mutation_service.rs
        import_service.rs
        export_service.rs

    infrastructure/
        aws/
            config.rs
            credentials.rs
            dynamodb.rs
            sts.rs

        filesystem/
            import.rs
            export.rs

    metadata/
        table_metadata.rs
        metadata_cache.rs
        index_resolver.rs

    query_parser/
        lexer.rs
        parser.rs
        ast.rs
        semantic_analyzer.rs
        operation_detector.rs
        planner.rs
        alias_builder.rs
        function_registry.rs

    models/
        dynamodb_value.rs
        api_models.rs

    commands/
        auth_cmds.rs
        table_cmds.rs
        query_cmds.rs
        mutation_cmds.rs
        operation_cmds.rs
        import_export_cmds.rs

    main.rs


Principio:

    Parser
       |
       v
    AST
       |
       v
    Semantic Analyzer
       |
       v
    Execution Planner
       |
       v
    Execution Plan
       |
       v
    Executor
       |
       v
    AWS SDK


El parser nunca ejecuta AWS.


================================================================================
10. MODELO DE DOMINIO DYNAMODB
================================================================================

10.1 DynamoValue

Soportar todos los tipos:

    S
    N
    B
    BOOL
    NULL
    M
    L
    SS
    NS
    BS


Los números deben conservar precisión.

Ejemplo:

    N = "900719925474099312345"

Debe permanecer exactamente como valor decimal, no convertirse a f64.


Modelo conceptual:

    DynamoValue

        S(String)

        N(String)

        B(Binary)

        Bool(bool)

        Null

        Map(Map<String, DynamoValue>)

        List(Vec<DynamoValue>)

        StringSet(Vec<String>)

        NumberSet(Vec<String>)

        BinarySet(Vec<Binary>)


10.2 JSON

DynamoDB JSON:

    {"N":"123.456"}

debe conservarse sin pérdida.

Nunca convertir silenciosamente valores numéricos DynamoDB a JavaScript
Number cuando pueda existir pérdida de precisión.


================================================================================
11. TABLE METADATA
================================================================================

El motor inteligente necesita conocer la estructura real de la tabla.

TableMetadata:

    TableName
    ARN
    Region
    Status
    Partition Key
    Sort Key
    Attribute Definitions
    Global Secondary Indexes
    Local Secondary Indexes
    Index Partition Keys
    Index Sort Keys
    Projection
    Billing Mode
    Provisioned Capacity
    Item Count
    Table Size
    Streams
    TTL
    Encryption
    Point-in-Time Recovery


Flujo:

    describe_table
        |
    TableMetadata
        |
    MetadataCache
        |
    Query Analyzer / Planner


La metadata deberá refrescarse e invalidarse cuando corresponda.


================================================================================
12. MOTOR DE CONSULTAS INTELIGENTE
================================================================================

Este es el componente diferencial del producto.


12.1 Lexer

Soportar:

- Identificadores.
- Literales.
- Operadores.
- Paréntesis.
- Comas.
- Placeholders.
- Funciones.
- Keywords.

Debe proporcionar:

    line
    column

para errores.


12.2 Parser

Separar correctamente los contextos:

    KeyConditionExpression
    FilterExpression
    ProjectionExpression
    UpdateExpression
    ConditionExpression


El AST debe conocer el contexto.


12.3 AST

Modelo conceptual:

    Expression

        And
        Or
        Not
        Comparison
        FunctionCall
        AttributePath
        ValueReference
        Literal


12.4 Semantic Analyzer

Después del parser:

    AST
      |
      +--> Validate context
      +--> Resolve attributes
      +--> Resolve aliases
      +--> Detect keys
      +--> Validate operators
      +--> Resolve indexes
      +--> Validate functions
      |
      v
    Semantic Model


12.5 Execution Planner

El planner genera:

    GetItem
    Query
    Scan
    FullScan
    Invalid


================================================================================
13. EXECUTION PLAN
================================================================================

13.1 GetItem

Requiere:

- Partition key exacta.
- Si la tabla tiene Sort Key, resolver la key completa.


Modelo:

    GetItem {
        table
        key
    }


GetItem no requiere paginación.


13.2 Query

Requiere:

- Partition key válida.
- Tabla o índice identificado.
- Condición válida.
- Limit obligatorio.


Modelo conceptual:

    Query {
        table
        index
        key_condition
        filter_expression
        projection
        limit
        consistent_read
    }


REGLA:

    limit > 0

Nunca:

    limit = null
    limit = 0


13.3 Scan

Requiere:

- Limit obligatorio.


Modelo:

    Scan {
        table
        filter_expression
        projection
        limit
        consistent_read
    }


REGLA:

    limit > 0

Nunca:

    limit = null
    limit = 0


13.4 FullScan

Es un tipo de operación diferente:

    FullScan {
        table
        filter_expression
        projection
        page_limit
    }


`page_limit` también debe ser > 0.

FullScan no significa:

    una petición ilimitada

Significa:

    repetir páginas limitadas hasta encontrar el final de la tabla.


================================================================================
14. LIMIT OBLIGATORIO
================================================================================

Valores recomendados:

    MIN_PAGE_SIZE = 1
    DEFAULT_PAGE_SIZE = 50
    MAX_PAGE_SIZE = 500


Valores disponibles en UI:

    10
    20
    50
    100
    250
    500


El usuario puede seleccionar el tamaño.

Pero nunca:

    Unlimited


La configuración NO puede eliminar el límite.


14.1 Validación en Rust

Aunque el frontend envíe:

    limit = null

o:

    limit = 0

Rust debe rechazar la operación.

La seguridad no depende del frontend.


14.2 Auto-Run

Auto-Run significa:

    "ejecutar automáticamente la primera página"


NO significa:

    "descargar todos los registros"


Ejemplo:

    Auto-Run = ON
    Page Size = 20

Abrir tabla:

    Scan
    Limit = 20

Resultado:

    20 items


Nunca:

    Scan page 1
    Scan page 2
    Scan page 3
    ...
    hasta el final


================================================================================
15. OPEN TABLE
================================================================================

Al abrir una tabla:

    Open Table
        |
        v
    Load Metadata
        |
        v
    Determine initial operation
        |
        v
    Query / Scan
        |
        v
    Limit = defaultPageSize
        |
        v
    Show first page


Si:

    defaultPageSize = 50

Entonces:

    Scan
    Limit = 50


Nunca:

    Scan
    Limit = undefined


Aunque el usuario tenga:

    Auto-Run = ON


================================================================================
16. REFRESH
================================================================================

Refresh respeta exactamente las mismas reglas.

Si:

    Page Size = 50

Refresh:

    Query/Scan
    Limit = 50


No ejecuta FullScan.


================================================================================
17. CAMBIO DE PAGE SIZE
================================================================================

Si el usuario cambia:

    50 -> 100

se debe invalidar la QuerySession actual.

Proceso:

    Reset cursor history
    Reset page
    Execute new request
    Limit = 100


No mezclar cursores creados con diferentes parámetros.


================================================================================
18. PAGINACIÓN
================================================================================

DynamoDB utiliza:

    LastEvaluatedKey


No existe navegación bidireccional nativa.

La aplicación implementará:

    Cursor History


Modelo:

    QuerySession

        request_parameters

        pages[]

            Page 1
                items
                count
                scanned_count
                consumed_capacity
                last_evaluated_key

            Page 2
                items
                count
                scanned_count
                consumed_capacity
                last_evaluated_key

        current_page


UI:

    [Previous] [Next]


Cada nueva página seguirá utilizando un Limit finito.


Ejemplo:

    Page Size = 20

    Page 1 -> 20 items
    Page 2 -> 20 items
    Page 3 -> 20 items


Nunca:

    while LastEvaluatedKey exists:
        load everything automatically


18.1 Comportamiento de Limit con FilterExpression

En DynamoDB, el parámetro `Limit` evalúa la cantidad de registros leídos antes
de aplicar el `FilterExpression` (`ScannedCount`), NO la cantidad de registros
resultantes devueltos (`Count`).

Por lo tanto:
- Una consulta con `Limit = 50` y un filtro muy restrictivo puede retornar
  menos de 50 registros (incluso 0) junto a un `LastEvaluatedKey`.
- DynamoDB Studio mostrará fielmente los registros retornados en esa página
  individual sin realizar iteraciones o bucles automáticos no solicitados.
- La UI mostrará transparentemente:
    * `Count` (items recibidos en la página)
    * `ScannedCount` (items evaluados por DynamoDB)
    * `ConsumedCapacity` (RCU consumidas en la petición)
- Si hay más datos (`LastEvaluatedKey` presente), el botón `[Next]` se habilitará
  para que el usuario decida explícitamente cuándo solicitar la siguiente página.



================================================================================
19. FULL TABLE SCAN
================================================================================

FullScan es una operación administrativa explícita.

Nunca debe ejecutarse automáticamente.

Para iniciar:

    Tools
        |
    Full Table Scan


Mostrar confirmación:

    FULL TABLE SCAN

    Table:
    users

    This operation will iterate through the entire table.

    It may consume significant read capacity and take a long time.

    Page size:
    [50 v]

    [Cancel]
    [Start Full Scan]


El usuario puede cancelar.


19.1 Implementación

FullScan:

    Page 1
        Limit = 50
        LastEvaluatedKey

    Page 2
        Limit = 50
        LastEvaluatedKey

    Page 3
        Limit = 50
        LastEvaluatedKey

    ...

    End of table


Nunca realizar una única petición ilimitada.


19.2 Casos de uso

FullScan puede utilizarse para:

- Exportación completa.
- Migración.
- Análisis.
- Procesamiento masivo.
- Herramientas administrativas.


Debe mostrar:

- Items procesados.
- Páginas procesadas.
- Tiempo.
- Consumed capacity.
- Errores.
- Progreso.
- Cancelación.


================================================================================
20. POLÍTICA DE SCAN
================================================================================

Tres modos:

SAFE:

    Query automático.
    Scan requiere confirmación.


BALANCED:

    Query automático.
    Scan requiere confirmación si puede ser costoso.


EXPERT:

    Scan normal puede auto-ejecutarse.


Incluso en EXPERT:

    Scan siempre tiene Limit.


EXPERT nunca significa:

    unlimited scan


================================================================================
21. EXPLICACIÓN DEL PLAN
================================================================================

Ejemplo Query:

    QUERY

    Table:
    orders

    Index:
    OrdersByCustomer

    Why:

    ✓ Partition key equality detected
    ✓ Sort key condition valid
    ✓ Matching GSI detected

    Operation:
    Query

    Limit:
    50


Ejemplo Scan:

    SCAN

    Table:
    orders

    Why:

    ✗ No valid partition key condition detected

    Limit:
    50

    Warning:

    This operation may read a large portion of the table.


================================================================================
22. CONTROL DE CAPACIDAD
================================================================================

Solicitar ReturnConsumedCapacity cuando corresponda.

Mostrar:

    ConsumedCapacity
    Count
    ScannedCount


Diferenciar:

    Estimated Behavior

de:

    Actual Consumed Capacity


No presentar estimaciones como consumo real.


================================================================================
23. AUTOCOMPLETADO
================================================================================

Monaco utilizará Completion Provider personalizado.

No implementar inicialmente un Language Server completo.

Autocomplete basado en:

- Atributos.
- PK.
- SK.
- GSIs.
- LSIs.
- Aliases.
- Funciones.
- Operadores.
- Placeholders.
- Contexto.


Crear:

    FunctionRegistry


Cada función:

    name
    documentation
    allowed_contexts
    argument_count
    argument_types


El mismo registro será utilizado por:

- Autocomplete.
- Semantic analyzer.
- Validation.


================================================================================
24. QUERY COOKBOOK
================================================================================

Empty State al abrir tabla.

Ejemplos:

- GetItem.
- Query por PK.
- Query por PK + SK.
- begins_with.
- BETWEEN.
- GSI.
- attribute_exists.
- contains.
- Nested attributes.
- Projection.


Los ejemplos deberán adaptarse a metadata real cuando sea posible.


================================================================================
25. WORKSPACE
================================================================================

IDE-like workspace.

Paneles:

    Left
        Connections / Tables

    Center
        Tabs

    Right
        Inspector

    Bottom
        Operations


Paneles:

- Resizable.
- Collapsible.
- Toggleable.


================================================================================
26. TABLE TABS
================================================================================

Cada tabla abierta tendrá una pestaña.

Ejemplo:

    users
    orders
    payments


Dentro:

    Data
    Table Inspector


================================================================================
27. TABLE INSPECTOR
================================================================================

No utilizar "DDL".

Nombre:

    Table Inspector


Mostrar:

- Table Name.
- ARN.
- Region.
- Status.
- Partition Key.
- Sort Key.
- GSIs.
- LSIs.
- Projection.
- Billing Mode.
- Capacity.
- Encryption.
- TTL.
- Streams.
- PITR.
- Item Count.
- Table Size.


También:

    Raw JSON

para usuarios avanzados.


================================================================================
28. FRONTEND STATE
================================================================================

Separar UI state de server/domain state.

Stores:

    useConnectionStore
    useWorkspaceStore
    useSettingsStore
    useTableMetadataStore
    useQueryStore
    useTableDataStore
    useMutationStore
    useOperationStore


28.1 ConnectionStore

- Profiles.
- Selected profile.
- Region.
- Connection status.
- Authentication status.

Nunca:

- credentials.


28.2 WorkspaceStore

- Tabs.
- Active tab.
- Layout.
- Panels.
- Active view.


28.3 SettingsStore

Persistencia local gestionada vía `tauri-plugin-store` (archivo JSON local seguro en AppData).

Valores persistidos:
- Theme (light/dark/system).
- Editor preferences.
- Page size predeterminado.
- Maximum page size permitido.
- Auto-run.
- Scan confirmation mode.
- Conexiones y regiones seleccionadas recientemente (sin credenciales).


Ejemplo:

    defaultPageSize = 50
    maximumPageSize = 500
    autoRunOnTableOpen = true
    scanConfirmationMode = SAFE



28.4 TableMetadataStore

- Metadata cache.
- Index information.
- Loading.
- Errors.


28.5 QueryStore

- Current expression.
- Context.
- AST.
- Validation.
- Execution plan.
- Query session.
- Page size.


28.6 TableDataStore

- Current page.
- Page cache.
- Selected rows.
- Cursor history.


28.7 OperationStore

- Operation ID.
- Status.
- Progress.
- Duration.
- Cancellation.
- Consumed capacity.
- Errors.


================================================================================
29. AG GRID
================================================================================

AG Grid será responsable de la visualización tabular de datos.

Licenciamiento y Alcance:
- Se utilizará exclusivamente **AG Grid Community Edition (Licencia MIT)**.
- Cubre 100% de las necesidades del proyecto: virtualización de filas/columnas,
  renderers de celdas personalizados, column pinning básico, ordenamiento y
  selección de filas simple o múltiple.
- No se requerirán ni utilizarán componentes privativos de AG Grid Enterprise.
- La exportación a CSV/JSON se manejará a través del pipeline propio de la app.

Principios:

- Server-side pagination.
- No cargar tablas completas.
- Virtualización.
- Column pinning.
- Row selection.
- Dynamic columns.
- Custom cell renderers.


Representación:

    String -> Text
    Number -> Numeric representation preserving source
    Boolean -> Badge
    Null -> Null indicator
    List -> Expandable JSON
    Map -> Expandable JSON
    Set -> Chips / expandable view
    Binary -> Metadata + optional Base64


AG Grid no ejecutará AWS.


================================================================================
30. MONACO EDITOR
================================================================================

Usos:

1. Smart Query Editor.
2. JSON Item Editor.
3. Raw Table Schema / Inspector.
4. Opcionalmente UpdateExpression.


Configuración en Vite / Tauri v2:
- Los web workers de Monaco (`editor.worker.js`) se empaquetarán de forma local
  utilizando `vite-plugin-monaco-editor` o `@monaco-editor/react` con configuración
  de workers offline.
- Esto garantiza el cumplimiento estricto de la política de seguridad (CSP) de
  Tauri v2 sin realizar descargas externas de CDNs en tiempo de ejecución.


Características:

- Syntax highlighting.
- Autocomplete contextual mediante Completion Provider.
- Validation.
- Error locations.
- Formatting.
- Read-only según corresponda.



================================================================================
31. MUTACIONES
================================================================================

Operaciones:

    PutItem
    UpdateItem
    DeleteItem
    BatchWriteItem


Modal:

    Raw JSON
    Visual Form
    DynamoDB JSON


Validación estricta antes de AWS.


================================================================================
32. IMPORTACIÓN MASIVA
================================================================================

Pipeline:

    File
      |
    Parse
      |
    Validate
      |
    Chunk
      |
    BatchWrite
      |
    UnprocessedItems
      |
    Retry / Backoff
      |
    Progress
      |
    Result


Requisitos:

- Control de concurrencia.
- Retry.
- Backoff.
- UnprocessedItems.
- Cancelación.
- Progress.
- Error por item.
- Resumen.


================================================================================
33. EXPORTACIÓN
================================================================================

Formatos:

    JSON
    DynamoDB JSON
    CSV


JSON:
    Lossless.


DynamoDB JSON:
    Lossless.


CSV:
    Human-friendly.
    Puede requerir representación derivada.


Conversión:

    Map/List -> JSON string
    Binary -> Base64
    Set -> JSON array
    Null -> configurable


EXPORTACIÓN COMPLETA:

Una exportación de toda una tabla utilizará FullScan.

Nunca:

    Scan ilimitado


Pipeline:

    FullScan
       |
    Page Limit = N
       |
    Write page
       |
    Next cursor
       |
    ...
       |
    Complete


===============================================================================
34. IPC & TIPADO END-TO-END
================================================================================

Evitar:

    invoke("do_everything", arbitrary_json)


Generación de Tipos Automática (Rust ↔ TypeScript):
- Se integrará **`tauri-specta`** (o `ts-rs`) para generar automáticamente
  el archivo de definiciones de TypeScript (`src/types/bindings.ts`) a partir
  de los structs, enums y comandos de Rust (`QueryPlan`, `DynamoValue`,
  `TableMetadata`, `AppError`, etc.).
- Garantiza type-safety absoluto en tiempo de compilación y previene desincronizaciones
  manuales entre el frontend y el backend de Rust.


Comandos IPC específicos:

    list_profiles
    resolve_connection
    list_regions
    list_tables
    describe_table
    get_table_metadata
    execute_query
    execute_scan
    execute_full_scan
    get_item
    put_item
    update_item
    delete_item
    batch_write
    cancel_operation
    export_items
    import_items


Todos los argumentos serán validados en Rust.


================================================================================
35. CANCELACIÓN DE OPERACIONES
================================================================================

Toda operación larga tendrá:

    operation_id


Mecanismo Técnico en Rust:
- Se implementará un registro global de operaciones en memoria:
    `OperationRegistry = Arc<RwLock<HashMap<OperationId, CancellationToken>>>`
- Cada tarea tokio (`FullScan`, `Import`, `Export`, consultas paginadas) recibirá un
  `tokio_util::sync::CancellationToken`.
- Al invocar el comando `cancel_operation(operation_id)` desde el frontend:
  1. Rust busca el token en el registro y ejecuta `token.cancel()`.
  2. El bucle de paginación o procesamiento detecta la cancelación cooperativa
     antes de la siguiente llamada de red y aborta inmediatamente.
  3. Se libera el contexto y se emite el estado `Cancelled` al frontend.


Estados:

    Created
    Running
    Cancelling
    Cancelled
    Completed
    Failed


UI:

    Scan running...

    Page: 23
    Items processed: 1,150
    Capacity: 43.5 RCU

    [Cancel]


Aplica especialmente a:

- FullScan.
- Import.
- Export.
- Large operations.



================================================================================
36. ERROR MODEL
================================================================================

Categorías:

    AuthenticationError
    AuthorizationError
    AwsError
    ValidationError
    ParserError
    PlanningError
    SerializationError
    FileSystemError
    Cancelled
    InternalError


Cada error:

    code
    message
    retryable
    details


No exponer secretos.


================================================================================
37. ESTRUCTURA FRONTEND
================================================================================

src/

    main.tsx

    store/
        useConnectionStore.ts
        useWorkspaceStore.ts
        useSettingsStore.ts
        useTableMetadataStore.ts
        useQueryStore.ts
        useTableDataStore.ts
        useMutationStore.ts
        useOperationStore.ts

    components/

        layout/
            AppDock.tsx
            Sidebar.tsx
            RightInspector.tsx
            BottomOperations.tsx

        workspace/
            TableTabs.tsx
            Toolbar.tsx
            SmartFilterBar.tsx
            QueryPlanPanel.tsx
            PageSizeSelector.tsx

        views/
            DataGrid.tsx
            JsonEditor.tsx
            TableInspector.tsx

        dialogs/
            AuthPromptDialog.tsx
            MfaPromptDialog.tsx
            MutationModal.tsx
            QueryCookbookModal.tsx
            DeleteConfirmDialog.tsx
            ScanConfirmDialog.tsx
            FullScanConfirmDialog.tsx
            ImportDialog.tsx
            ExportDialog.tsx

    services/
        tauri/
            auth.ts
            tables.ts
            queries.ts
            mutations.ts
            operations.ts

    utils/
        formatting.ts
        dynamodb.ts
        errors.ts


================================================================================
38. ESTRUCTURA RUST
================================================================================

src-tauri/src/

    main.rs

    domain/
        connection.rs
        table.rs
        index.rs
        item.rs
        query.rs
        execution_plan.rs
        operation.rs
        error.rs

    application/
        connection_service.rs
        table_service.rs
        query_service.rs
        mutation_service.rs
        import_service.rs
        export_service.rs

    infrastructure/
        aws/
            config.rs
            credentials.rs
            dynamodb.rs
            sts.rs

        filesystem/
            import.rs
            export.rs

    metadata/
        table_metadata.rs
        metadata_cache.rs
        index_resolver.rs

    query_parser/
        lexer.rs
        parser.rs
        ast.rs
        semantic_analyzer.rs
        operation_detector.rs
        planner.rs
        alias_builder.rs
        function_registry.rs

    models/
        dynamodb_value.rs
        api_models.rs

    commands/
        mod.rs
        auth_cmds.rs
        table_cmds.rs
        query_cmds.rs
        mutation_cmds.rs
        operation_cmds.rs
        import_export_cmds.rs


================================================================================
39. DEPENDENCIAS
================================================================================

Rust (Cargo.toml):

    tauri v2
    tauri-plugin-dialog
    tauri-plugin-fs
    tauri-plugin-store       # Persistencia local de settings y UI state
    serde
    serde_json
    tokio
    tokio-util               # CancellationToken para cancelación de operaciones
    aws-config
    aws-sdk-dynamodb
    aws-sdk-sts
    csv

Build / Codegen Rust:

    tauri-specta             # Generación automática de tipos TS desde Rust

Recomendadas / Utilidades:

    thiserror
    tracing
    tracing-subscriber
    uuid
    proptest


Frontend (package.json):

    react
    react-dom
    typescript
    zustand
    ag-grid-react            # AG Grid Community (MIT)
    ag-grid-community        # AG Grid Community (MIT)
    @monaco-editor/react
    vite-plugin-monaco-editor # Workers offline para CSP Tauri
    @tauri-apps/api
    @tauri-apps/plugin-dialog
    @tauri-apps/plugin-fs
    @tauri-apps/plugin-store
    tailwindcss
    allotment                # Split panels resizables
    lucide-react
    vitest


Las versiones exactas deberán fijarse mediante lockfiles (`Cargo.lock` y `package-lock.json`).



================================================================================
40. TESTING
================================================================================

40.1 DynamoValue

Probar:

- S.
- N.
- B.
- BOOL.
- NULL.
- M.
- L.
- SS.
- NS.
- BS.

Especialmente:

- Números grandes.
- Números negativos.
- Decimales.
- Muchos dígitos.


40.2 Parser

Probar:

- PK equality.
- PK + SK equality.
- PK + SK >.
- PK + SK >=.
- PK + SK <.
- PK + SK <=.
- BETWEEN.
- begins_with.
- AND.
- OR.
- NOT.
- Parentheses.
- Nested attributes.
- attribute_exists.
- attribute_not_exists.
- attribute_type.
- contains.
- size.
- Reserved words.
- Aliases.
- Invalid syntax.
- Invalid contexts.


40.3 Planner

Probar:

    AST
      ->
    Semantic Analysis
      ->
    ExecutionPlan


Casos:

- GetItem.
- Query table.
- Query GSI.
- Query LSI.
- Scan.
- FullScan.
- Invalid.
- Ambiguous index.


40.4 Limit Safety Tests

Estos tests son obligatorios.

Verificar que:

    Query sin limit -> FAIL

    Query limit = 0 -> FAIL

    Scan sin limit -> FAIL

    Scan limit = 0 -> FAIL

    Scan limit > MAX_PAGE_SIZE -> FAIL o clamp según política

    AutoRun -> siempre limitado

    OpenTable -> nunca FullScan

    Refresh -> siempre limitado

    FullScan -> utiliza páginas limitadas


Caso crítico:

    AutoRun = true
    PageSize = 50

Debe generar:

    Scan(limit=50)

Nunca:

    Scan(limit=None)


40.5 Property-Based Testing

Verificar:

- Parser nunca hace panic.
- Inputs inválidos generan errores.
- Planner nunca produce Query/Scan sin Limit.


40.6 Frontend

Vitest:

- Zustand.
- Query session.
- Cursor history.
- Page size.
- AutoRun.
- Scan confirmation.
- Operation lifecycle.
- Cancellation.
- Error rendering.


40.7 Integration

Utilizar LocalStack o AWS de testing.

Tablas:

    test-table
    test-table-with-sort-key
    test-table-with-gsi
    test-table-with-lsi


Probar:

- GetItem.
- Query.
- Scan.
- FullScan.
- Pagination.
- ConsumedCapacity.
- BatchWrite.
- UnprocessedItems.
- Retry.
- Sets.
- Nested data.
- Large items.


================================================================================
41. OBSERVABILIDAD
================================================================================

Cada operación tendrá:

    operation_id
    operation_type
    table
    region
    duration
    limit
    pages
    items
    consumed_capacity
    status


Nunca incluir:

    credentials
    tokens
    secrets


================================================================================
42. FASE 0 — TECHNICAL SPIKE
================================================================================

Objetivo:

Demostrar arquitectura mínima.

Implementar:

- Tauri.
- React.
- Rust.
- AWS SDK.
- Profile.
- Region.
- List tables.
- Describe table.
- Leer una página limitada.

IMPORTANTE:

La primera lectura ya debe utilizar Limit.

Ejemplo:

    Scan
    Limit = 10


Nunca desarrollar primero un Scan ilimitado.


================================================================================
43. FASE 1 — AWS CONNECTION LAYER
================================================================================

Implementar:

- Profile discovery.
- AWS config.
- Credentials.
- SSO.
- AssumeRole.
- MFA.
- Region.
- List tables.
- Describe table.
- Error handling.
- Credential isolation.


================================================================================
44. FASE 2 — DOMAIN MODEL
================================================================================

Implementar:

- DynamoValue.
- TableMetadata.
- IndexMetadata.
- QueryRequest.
- QueryResult.
- QuerySession.
- ExecutionPlan.
- Operation.
- AppError.


Desde esta fase:

    Query.limit
    Scan.limit
    FullScan.page_limit

deben formar parte obligatoria del modelo.


================================================================================
45. FASE 3 — METADATA ENGINE
================================================================================

Implementar:

- Table metadata cache.
- Index resolution.
- Key resolution.
- Metadata refresh.
- Cache invalidation.


================================================================================
46. FASE 4 — QUERY ENGINE
================================================================================

Implementar:

- Lexer.
- Parser.
- AST.
- Semantic analyzer.
- Function registry.
- Alias builder.
- Operation detector.
- Execution planner.
- Query executor.
- Scan executor.
- GetItem executor.
- FullScan executor.


Flujo:

    Expression
       |
       v
    AST
       |
       v
    Semantic Analysis
       |
       v
    Execution Plan
       |
       v
    AWS


================================================================================
47. FASE 5 — FRONTEND CORE
================================================================================

Implementar:

- Layout.
- Sidebar.
- Connections.
- Tables.
- Tabs.
- Query Editor.
- Query Plan.
- AG Grid.
- Table Inspector.
- Operation panel.
- Page Size selector.


Al abrir tabla:

    Load metadata
        |
    AutoRun?
        |
    YES
        |
    First page only
        |
    Limit = configured page size


================================================================================
48. FASE 6 — PAGINATION
================================================================================

Implementar:

- Query sessions.
- LastEvaluatedKey.
- Cursor history.
- Next.
- Previous.
- Page cache.
- Limit.
- Page size configuration.


Nunca:

    Automatic full-table traversal.


================================================================================
49. FASE 7 — QUERY UX
================================================================================

Implementar:

- Autocomplete.
- Syntax validation.
- Semantic validation.
- Cookbook.
- Query explanation.
- Scan confirmation.
- Capacity warnings.
- Page size selector.


================================================================================
50. FASE 8 — MUTATIONS
================================================================================

Implementar:

- PutItem.
- UpdateItem.
- DeleteItem.
- Visual editor.
- JSON editor.
- DynamoDB JSON.
- Delete confirmation.


================================================================================
51. FASE 9 — BATCH / IMPORT / EXPORT
================================================================================

Implementar:

- BatchWrite.
- Retry.
- Backoff.
- UnprocessedItems.
- Import JSON.
- Import DynamoDB JSON.
- Export JSON.
- Export DynamoDB JSON.
- Export CSV.
- FullScan pipeline.
- Progress.
- Cancellation.


FullScan seguirá utilizando:

    page_limit > 0


================================================================================
52. FASE 10 — HARDENING
================================================================================

Implementar:

- Security audit.
- Capability restrictions.
- CSP.
- Error review.
- Parser fuzzing.
- Property tests.
- Integration tests.
- Performance tests.
- Memory tests.
- Large table tests.
- Limit safety tests.
- FullScan safety tests.


================================================================================
53. MVP
================================================================================

El MVP oficial será:

- AWS Profile discovery.
- Profile selection.
- Region selection.
- Credential resolution.
- SSO cuando corresponda.
- List tables.
- Table metadata.
- Open table.
- GetItem.
- Query.
- Scan.
- Limit obligatorio.
- Page size configurable.
- AutoRun limitado a primera página.
- Scan confirmation.
- Pagination.
- AG Grid.
- JSON inspection.
- Consumed capacity.
- Typed errors.
- Operation cancellation.
- Basic autocomplete.
- Basic query explanation.


No forman parte del MVP:

- Advanced docking.
- Full CRUD visual avanzado.
- Batch import.
- CSV avanzado.
- Full LSP.
- Multi-window.
- Advanced analytics.


================================================================================
54. PERFORMANCE
================================================================================

Principios:

- No cargar tablas completas.
- Server-side pagination.
- Limit obligatorio.
- Evitar clones grandes.
- Evitar re-renderizados globales.
- Zustand selectors.
- AG Grid virtualization.
- IPC payloads controlados.
- Metadata cache.
- Page cache cuando corresponda.


Flujo:

    DynamoDB
        |
    Limited Page
        |
    Rust
        |
    Typed IPC
        |
    Zustand
        |
    AG Grid


================================================================================
55. CI/CD
================================================================================

GitHub Actions.

Plataformas:

- macOS.
- Windows.
- Ubuntu.


Pipeline:

    checkout
      |
    Node setup
      |
    Rust setup
      |
    npm ci
      |
    cargo fmt --check
      |
    cargo clippy
      |
    cargo test
      |
    frontend tests
      |
    frontend build
      |
    Tauri build
      |
    artifacts
      |
    release


Utilizar:

    npm ci


No:

    npm install


Activar cache para:

- npm.
- Cargo.


================================================================================
56. RELEASE / DISTRIBUCIÓN
================================================================================

macOS:

- Apple Silicon.
- Intel cuando corresponda.
- Code signing.
- Notarization.


Windows:

- Code signing.
- Installer.


Linux:

- AppImage.
- Otros formatos según necesidad.


Definir:

- Minimum OS.
- Architecture targets.
- Update strategy.
- Release channels.


================================================================================
57. PRINCIPIOS DE DISEÑO
================================================================================

1. Rust controla AWS.
2. React controla UX.
3. Nunca enviar credenciales al frontend.
4. El parser nunca ejecuta operaciones.
5. El planner decide la operación.
6. El executor ejecuta el plan.
7. Query siempre tiene Limit.
8. Scan siempre tiene Limit.
9. FullScan es una operación separada.
10. FullScan nunca es automático.
11. Abrir una tabla nunca descarga toda la tabla.
12. AutoRun solo carga la primera página.
13. Refresh siempre respeta Limit.
14. Page Size nunca puede ser Unlimited.
15. El frontend no es la única capa de validación.
16. Rust debe rechazar Query/Scan sin Limit.
17. Los números DynamoDB deben conservar precisión.
18. Las operaciones largas deben poder cancelarse.
19. Los errores deben ser tipados.
20. La metadata de tabla es parte fundamental del dominio.
21. La paginación se basa en historial de cursores.
22. JSON DynamoDB debe ser lossless.
23. CSV es una representación derivada.
24. Los permisos Tauri siguen least privilege.
25. La aplicación explica por qué ejecutará Query o Scan.
26. Server-side pagination es el comportamiento predeterminado.
27. Las operaciones AWS son observables.
28. El MVP prioriza lectura segura y correcta.
29. Cada componente debe poder probarse aisladamente.
30. Ninguna configuración de usuario puede eliminar el límite de recuperación.


================================================================================
58. FLUJO FINAL DE UNA QUERY
================================================================================

Usuario escribe:

    pk = :customer AND begins_with(sk, :prefix)


Monaco
    |
    v

Lexer
    |
    v

Parser
    |
    v

AST
    |
    v

Semantic Analyzer
    |
    +--> Resolve table metadata
    +--> Resolve PK
    +--> Resolve SK
    +--> Resolve index
    +--> Validate operators
    +--> Resolve aliases
    |
    v

Execution Planner
    |
    v

QueryPlan
    |
    +--> Table
    +--> Index
    +--> KeyCondition
    +--> Filter
    +--> Projection
    +--> Limit = 50
    |
    v

Query Executor
    |
    v

AWS DynamoDB
    |
    v

QueryResult
    |
    +--> Items
    +--> Count
    +--> ScannedCount
    +--> LastEvaluatedKey
    +--> ConsumedCapacity
    |
    v

QuerySession
    |
    v

Zustand
    |
    v

AG Grid


================================================================================
59. FLUJO FINAL DE APERTURA DE TABLA
================================================================================

Usuario:

    Open "users"


    |
    v


Load Table Metadata


    |
    v


AutoRun enabled?


    |
    +---- NO ----> Show empty state / cookbook
    |
    |
    YES
    |
    v


Determine initial operation


    |
    v


No valid key condition


    |
    v


SCAN


    |
    v


Limit = defaultPageSize


    |
    v


Example:

    Scan
    Limit = 50


    |
    v


Return first page


    |
    v


Show:

    50 items
    More results available


    |
    v


User clicks:

    Next


    |
    v


Scan
    Limit = 50
    ExclusiveStartKey = previous LastEvaluatedKey


Nunca:

    Scan without Limit


Nunca:

    Scan all records automatically.


================================================================================
60. FLUJO FINAL DE FULL SCAN
================================================================================

Usuario selecciona:

    Full Table Scan


    |
    v


Confirmation


    |
    v


User confirms


    |
    v


FullScan


    |
    +--> Page 1
    |      Limit = 50
    |
    +--> Page 2
    |      Limit = 50
    |
    +--> Page 3
    |      Limit = 50
    |
    +--> ...
    |
    v


End of table


Durante el proceso:

    Items processed
    Pages processed
    Consumed capacity
    Progress
    Errors
    Cancel


FullScan nunca significa una única operación ilimitada.


================================================================================
61. CRITERIO DE ÉXITO DEL MVP
================================================================================

El MVP será técnicamente válido cuando un usuario pueda:

1. Abrir DynamoDB Studio.
2. Seleccionar un profile AWS.
3. Seleccionar una región.
4. Ver sus tablas.
5. Abrir una tabla.
6. Ver PK, SK e índices.
7. Configurar Page Size.
8. Abrir una tabla con AutoRun.
9. Recuperar únicamente la primera página.
10. Verificar que Query/Scan tienen Limit.
11. Escribir una consulta.
12. Ver qué operación se ejecutará.
13. Entender por qué se eligió.
14. Recibir advertencia antes de un Scan cuando corresponda.
15. Ejecutar Query/Scan con Limit.
16. Navegar por páginas.
17. Ver ConsumedCapacity.
18. Cancelar operaciones largas.
19. Inspeccionar items sin perder precisión.
20. No exponer credenciales al frontend.
21. Recibir errores comprensibles.
22. Ejecutar en Windows, macOS y Linux.


================================================================================
62. REGLA DE SEGURIDAD DEFINITIVA
================================================================================

Esta regla debe considerarse una invariante del sistema:

    QUERY
        |
        +--> LIMIT > 0
        |
        X--> UNLIMITED


    SCAN
        |
        +--> LIMIT > 0
        |
        X--> UNLIMITED


    OPEN TABLE
        |
        +--> FIRST PAGE ONLY
        |
        X--> FULL TABLE


    AUTO-RUN
        |
        +--> FIRST PAGE ONLY
        |
        X--> FULL TABLE


    REFRESH
        |
        +--> CURRENT CONFIGURED LIMIT
        |
        X--> FULL TABLE


    FULL SCAN
        |
        +--> EXPLICIT USER ACTION
        +--> CONFIRMATION
        +--> PAGINATED REQUESTS
        +--> PAGE LIMIT
        +--> PROGRESS
        +--> CANCELLATION
        |
        X--> SINGLE UNLIMITED REQUEST


================================================================================
63. ARQUITECTURA RESUMIDA
================================================================================

                         DYNAMODB STUDIO

    +---------------------------------------------------------+
    |                      React UI                           |
    |                                                         |
    | Sidebar | Tabs | Monaco | AG Grid | Inspector           |
    |         |      |        |         |                     |
    |         |      |        |         +-- Page Size         |
    |         |      |        +------------ Results            |
    |         |      +--------------------- Query              |
    +--------------------------+------------------------------+
                               |
                         Typed Tauri IPC
                               |
    +--------------------------v------------------------------+
    |                 Tauri Commands                          |
    +--------------------------+------------------------------+
                               |
    +--------------------------v------------------------------+
    |                Application Layer                        |
    |                                                         |
    | Connection | Table | Query | Mutation | Import/Export   |
    +-------------+------------------------+------------------+
                  |                        |
          +-------v--------+       +-------v--------+
          | Query Engine   |       | Metadata       |
          |                |       | Engine         |
          | Lexer          |       |                |
          | Parser         |       | Table Metadata |
          | AST            |       | Index Metadata |
          | Analyzer       |       | Cache          |
          | Planner        |       +----------------+
          +-------+--------+
                  |
           Execution Plan
                  |
          +-------v-----------------------+
          | AWS Infrastructure            |
          |                               |
          | Credentials                   |
          | AWS Config                    |
          | DynamoDB                      |
          | STS                           |
          +---------------+---------------+
                          |
                          v
                     AWS Services


================================================================================
64. RESULTADO ESPERADO
================================================================================

El producto debe sentirse como:

    "Un IDE nativo para DynamoDB"

y no simplemente:

    "Un CRUD gráfico para tablas DynamoDB"


La diferenciación principal:

    Usuario escribe una expresión
            |
            v
    DynamoDB Studio analiza
            |
            v
    Determina operación
            |
            v
    Identifica tabla / índice / claves
            |
            v
    Genera Execution Plan
            |
            v
    Explica por qué
            |
            v
    Determina si puede ser costoso
            |
            v
    Aplica LIMIT obligatorio
            |
            v
    Ejecuta únicamente una página
            |
            v
    Muestra resultados
            |
            v
    Muestra capacidad consumida
            |
            v
    Usuario decide si quiere
    recuperar la siguiente página


================================================================================
FIN DEL PLAN TÉCNICO
================================================================================
