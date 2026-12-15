# CHANGELOG — @ingadhoc/docs-platform

Los repos de contenido consumen este paquete **pineado por tag**, así que este
archivo es el que dice qué se están perdiendo mientras no suben el pin.

**Convención (la parsea `bin/drift-check.mjs`, no la rompas):**

- una sección por versión: `## vX.Y.Z — AAAA-MM-DD` (la fecha es obligatoria:
  es la que permite medir el lag de adopción);
- un ítem por cambio, con el módulo adelante: `- indice: …`;
- los cambios de seguridad arrancan con la etiqueta **`[seguridad]`**;
- un ítem `[seguridad]` que nombra `guard` o `gate` **bloquea el CI** de los
  consumidores rezagados. Los demás se reportan y no bloquean.

---

## v0.37.0 — 2026-12-15

- **motor: el agente también relaja el `and` cuando sólo uno o dos artículos
  tienen todos los términos.** Una palabra de la pregunta que la página buena
  no dice («cómo **creo** un diario de exportación», «actualizar stock
  **existente** de forma masiva desde Excel») dejaba como único resultado un
  artículo que las tenía todas por casualidad, y la página buena quedaba
  afuera. Ahora se suman los que tienen dos tercios de los términos, con
  `modo: "and-relajado"`, igual que en el buscador del sitio. Con cero
  completos el agente sigue con su relleno OR, que trae más y pide verificar.
  `persona` no cambia. Medido con el banco sobre oba-docs, perfil agente:
  validación @3 74 % → 78 % y MRR 0,696 → 0,728, sin casos que empeoren en el
  golden set, los ciegos ni la validación; tuqui-docs sin medir.

## v0.36.0 — 2026-12-03

- **mcp-handler: sale la tool `feedback`.** El MCP ofrece solo `mapa`,
  `buscar` y `leer`. El feedback sobre la docu lo carga una persona con
  `tuqui-report-feedback`, en el proyecto 1458 de Odoo: la tool abría issues
  que nadie procesaba. `crearMcp()` ya no recibe `crearIssue`, y sale el
  export `@ingadhoc/docs-platform/feedback`. Para el consumidor: sacar el
  import de `crearFeedback` y el `crearIssue` de `api/mcp.mjs`, las claves
  `feedback` y `feedbackRutea` del config del MCP, y `GITHUB_REPO` y
  `DOCS_FEEDBACK_GITHUB_TOKEN` del deploy.

## v0.35.1 — 2026-11-06

- **theme: la página `/changes` se lee mejor.** El diff va con la letra del
  sitio y no en monoespaciada, porque lo lee un PO y casi siempre es prosa. Lo
  que sale y lo que entra, uno al lado del otro, ya no quedan pegados
  («septiembreagosto»): llevan un margen entre los dos. Sin cambios para el
  consumidor: alcanza con subir el pin.

## v0.35.0 — 2026-11-05

- **plugin: la página `/changes` en los previews de PR.** Lista las páginas
  que cambia el PR (modificadas, nuevas y borradas), con un link a cada una en
  el preview y el diff por palabra de su texto. Compara el índice para agentes
  del commit base contra el del build, así que muestra lo que se publica y no
  necesita git. Se prende pasando la ruta del índice base en
  `DOCS_INDICE_BASE` (o la opción `indiceBase`); sin ella nada cambia. Para el
  consumidor: armar el índice del commit base en el job `build` del PR y
  apuntar el comentario del preview a `{url}/changes` (ver *La página de
  cambios del preview* en el README). Suma la dependencia `diff`.

## v0.34.0 — 2026-11-03

- **theme: una sección vacía en una versión ya no tira el build de esa
  versión.** El item `docSidebar` del navbar no se dibuja si su sidebar está
  vacía en la versión que se muestra. Antes, theme-classic tiraba
  `DocSidebarNavbarItem: Sidebar with ID "guias" doesn't have anything to be
  linked to.` y, como el navbar está en todas las páginas, se caía el build
  entero de esa versión (en oba-docs, 510 páginas de la 18 al dejar `guias`
  solo en 19). La búsqueda de la sidebar es la misma que hace Docusaurus; una
  sidebar que no declara ninguna versión sigue fallando con su mensaje, porque
  es un error de configuración. Sin cambios para el consumidor: alcanza con
  subir el pin.

## v0.33.0 — 2026-10-29

- **mcp: `mapa`, `buscar` y `leer` se declaran de solo lectura.** Las tres
  tools llevan `annotations: { readOnlyHint: true, openWorldHint: false }`
  en `tools/list`; `feedback`, que crea un issue, lleva
  `{ readOnlyHint: false, destructiveHint: false }`. Sin la anotación, un
  cliente que frena las escrituras (las Pruebas de Tuqui) trataba las tres
  como escritura y no dejaba leer la documentación. El contenido de las
  respuestas no cambia.

## v0.32.2 — 2026-10-23

- **motor: un país sin documentación se dice, igual que una versión.**
  En el chat de un cliente, el agente pasó `paises: "ES"` porque el texto de la
  empresa decía «sede en España»: el `mensajePais` le había dicho «si el
  usuario es de otro país, repetí con `paises`» sin nombrar los valores
  válidos. El MCP lo aplicó en silencio y volvían solo páginas sin país. Ahora
  la búsqueda sigue igual, pero la respuesta suma `motivo: "pais-sin-docu"`,
  `paisesPedidos`, `paisesDisponibles` (los del vocabulario del corpus) y un
  `mensaje` con qué contestar: `paises` es la localización de Odoo de la base
  (`l10n_ar → AR`…), no la sede de la empresa ni el idioma; si el usuario es de
  ese país, lo propio de su país no está documentado y las páginas sin país
  aplican igual; si no se sabe la localización, repetir sin `paises`.
  Mezclado con uno que existe (`["ES","UY"]`), busca solo con UY y lo dice en
  `mensajePais`. Con una versión sin docu, avisa primero la versión y suma el
  país en `mensajePais`.
- **motor: el `mensajePais` por defecto nombra los otros países y cierra el
  loop**: «Si la localización de Odoo del usuario es otra (CL o UY), repetí con
  `paises`; si no la sabés, dejalo así.». Los valores salen del vocabulario.
- **motor: `paises` se normaliza.** Los códigos se comparan en mayúsculas y un
  string con comas se parte (`"UY, ar"` es UY y AR); antes los dos casos
  excluían todo. Vacío después de normalizar (`" "`, `","`) es no haberlo
  pasado: vuelve el país por defecto, en vez de excluir las páginas de país.
- **mcp: `versionesDisponibles`, `paisesDisponibles` y `paisesPedidos` van con
  los avisos**, antes de los datos. La description de `paises` lo ancla en la
  localización de Odoo (`l10n_ar → AR`…) y dice que no es la sede ni el
  idioma. Lo esencial de `buscar` pide «`paises` si sabés su localización (sin
  ella, AR)» en vez de «si sabés su país»: 589 de 600.

## v0.32.1 — 2026-10-23

- **mcp: los avisos para el agente van antes de los datos.** En la respuesta de
  las tools, `motivo`, `mensaje`, `mensajeEje`, `mensajePais`,
  `paisesAplicados`, `paisElegidoPor`, `aviso`, `nota` y los demás de
  `AVISOS` pasan adelante, y `resultados` (de `buscar`) y `body` (de `leer`)
  quedan después. Antes, `mensajePais` llegaba detrás de los 10 hits (unos
  15 KB), y en el chat de un cliente de Tuqui el modelo no lo vio. El contenido
  no cambia, solo el orden. El motor tampoco cambia, así que el sitio sigue igual.

## v0.32.0 — 2026-10-22

- **motor: una versión sin documentación se dice, no se sugiere sacar el
  filtro.** `buscar({ version: "17" })` devolvía cero con el hint «sacando el
  filtro `version` hay N»; el agente lo sacaba y le citaba la 19 a quien usa la
  17. Ahora `buscar` y `leer` responden `motivo: "valor-del-eje-sin-docu"`, las
  versiones que sí hay y un `mensaje` que pide decirle al usuario que su versión
  no está documentada. Si se pidieron varias y alguna existe, busca en esa y
  avisa de la otra en `mensajeEje`. Vale igual para un `project` que no existe.
- **motor: lo que `buscar` asumió del país va en texto.** Con país por defecto y
  sin `paises`, la respuesta suma `mensajePais`: qué país priorizó, si salió de
  la consulta o del sitio, y que los de otros países bajan sin excluirse.
  `paisesAplicados` y `paisElegidoPor` no cambian.
- **mcp: la description dice que `version` y `paises` son del usuario.** Lo
  esencial de `buscar` pide pasar siempre la versión del Odoo del usuario (con
  las que hay) y, si se sabe, su país (sin él se prioriza el del sitio, sin
  excluir: `paises` es un filtro duro y un país adivinado esconde la página
  correcta), y decir de dónde salieron; el de `leer`, la misma versión. El
  parámetro `version` lista las versiones con docu. Cada tool arranca con una
  frase en inglés («Search the docs…»), porque hay clientes que buscan las
  tools en inglés. Lo esencial sigue entrando en `LARGO_ESENCIAL`.

## v0.31.0 — 2026-10-21

- **motor: la persona busca con un `and` relajado cuando la consulta es
  conversacional.** Si hay menos de 3 artículos con todos los términos, se
  suman los que tienen al menos dos tercios, ordenados por puntaje, con
  `modo: "and-relajado"`. Con dos términos o menos no cambia nada, y nunca se
  relaja si algún término no está en el corpus: eso sigue siendo un tipeo (va
  al rescate) o algo que no documentamos (da cero). Va antes del rescate de
  tipeo, así que una palabra que existe («mitad») ya no se corrige como error.
  Es `PERFIL.persona.andRelajado`; el agente busca igual que antes, y su respuesta
  sólo cambia en el eco de `perfil` (`andRelajado: false`). Medido con el banco
  sobre oba-docs: casos a ciegas @3 36 % → 62 %, validación @3 57 % → 74 %,
  respuestas en cero 35 % → 15 %. El costo: un caso de validación que debía
  declinar («sincronizo publicaciones con Amazon») ahora trae 3 resultados.

## v0.30.0 — 2026-10-21

- **motor: los compuestos con `e-` son una sola palabra.** `e-ticket`,
  `e-factura`, `e-remito` y `e-resguardo` se indexan, se buscan y se marcan
  enteros (`eticket`), con guion o sin él. Sólo `e-` seguido de una letra:
  otras letras con guion (`X-Forwarded-For`, `A-0001`) y los slugs de los links
  (`facturar-y-cobrar`) se parten como siempre. Antes se partían en «e» +
  «ticket», y `e-ticket` llevaba al servicio de asistencia en vez de a la
  factura electrónica de Uruguay; ahora el término es propio de Uruguay y el
  país se detecta solo. La palabra suelta (`ticket`, `remito`) deja de traer
  las páginas que sólo tienen el compuesto. Cambia el tokenizer del índice, así
  que vale para el agente y para el sitio.
- **motor: el fragmento no trae la fila separadora de las tablas.** `| --- |`
  y las líneas horizontales (`---`) llegaban como «--- ---» en medio del texto.
  Se detecta con dos chequeos lineales: una sola expresión con cuantificadores
  anidados tardaba exponencialmente en una línea de guiones seguida de texto.
- **motor: un término que coincide en el cuerpo y en `raices` conserva el
  cuerpo.** El OR de MiniSearch se quedaba sólo con la segunda lista de campos
  de un término encontrado por las dos búsquedas, así que `e-ticket` perdía el
  cuerpo y el hit llegaba sin fragmento y sin `resaltar.terminos`. Las dos
  búsquedas se juntan ahora en el motor, con el mismo puntaje: el orden no
  cambia en ningún caso del banco.

## v0.29.0 — 2026-10-21

**El buscador del sitio pasa al motor propio.** Al subir el pin, el consumidor
saca `@easyops-cn/docusaurus-search-local` de `themes` y de `site/package.json`;
el item `{ type: 'search' }` del navbar queda como está.

- **buscador: el `SearchBar` del sitio corre el motor del MCP** con
  `PERFIL.persona`, en un worker. Baja el índice de la versión en la que está
  el lector cuando el navegador queda libre o al entrar al buscador, filtra por
  el doc set activo y marca en cada resultado lo que encontró el motor. El
  combobox es propio: sale `@easyops-cn/autocomplete.js`, sin mantenimiento
  desde 2020.
- **buscador: la página `/search`** con todos los resultados, paginada.
- **buscador: el resaltado de la página de destino viaja en el historial** y no
  en `?_highlight=`: se va al vaciar o cambiar la búsqueda, y un link
  compartido no lo arrastra.
- **plugin: `postBuild` escribe `buscador/*.json`** desde
  `api/_generated/index.json`, uno por versión. Acepta la opción `indice` si el
  índice está en otro lugar.
- **busqueda: `opcionesDelTema()` queda sólo para los sitios sin migrar** y se
  borra cuando migren los tres.

## v0.28.0 — 2026-10-21

- **motor: el hit de la persona dice qué resaltar.** Con `PERFIL.persona`,
  cada hit trae `resaltar: { idioma, terminos, raices }`: los términos del
  índice que matchearon, con el prefijo y el tipeo ya resueltos. La nueva
  `ubicarTerminos(texto, resaltar)` los encuentra en un texto con el mismo
  analizador, así que el buscador del sitio resalta lo que encontró el motor:
  `costo de merc` marca «Costo» y «mercadería», y no «de» ni «Mercado». El
  perfil suma la capacidad `resaltado`, apagada para el agente: su respuesta
  sólo cambia en el eco de `perfil`.

## v0.27.0 — 2026-10-20

**Rompe el config de los tres consumidores**: al subir el pin hay que tocar
`docs.config.json` y el `buildCommand`. Un sitio sirve una sola audiencia y lo
interno de un producto va a la wiki (ADR 0022 de knowledge-management).

- **config: `audiences` lleva un solo valor** (`maxItems: 1`). Sigue siendo una
  lista para no cambiar la API del gate ni del MCP. Con dos, el validador
  falla y dice a dónde va lo interno. El validador suma `maxItems`.
- **config: `deploy` se fue** (`proyectos` y `guardDeFuga`). Un config que lo
  declare falla con «clave desconocida» y el mensaje dice qué sacar.
- **guard-fuga: se fue** (`lib/guard-fuga.mjs`, el export `./guard-fuga` y el
  bin `docs-guard-fuga`). Comparaba el build público contra lo que el
  preprocesador borraba del interno; sin dos builds del mismo repo no hay qué
  comparar. Hay que sacar `&& npx docs-guard-fuga …` del `buildCommand` y del
  script `guard`, y el preprocesador puede dejar de emitir
  `.guard/removido.json`.
- **bloques: la suite se fue**, con sus fixtures. Probaba el parseo de
  `:::interno` y el manifiesto de sondas del guard, que ya no existen. No se
  reemplaza por un chequeo que rechace `:::interno`: el estándar dejó de
  enseñarlo y un bloque nuevo lo frena la revisión de la página.
- **middleware: la referencia declara `['publico']`.** El gate no cambia: con
  una lista de un valor se comporta igual que antes.

Al subir el pin, `oba-docs` y `odumbo-docs` quedan con `audiences:
["publico"]`, sin `deploy` y sin `docs-guard-fuga`. `adhoc-docs` saca `deploy`
y `docs-guard-fuga` (buildCommand y script `guard`).

## v0.26.0 — 2026-10-15

- **motor: el sitio declara su país por defecto y la búsqueda sin país lo
  prefiere.** `metadata.paisPorDefecto` (opcional, uno de `metadata.paises`)
  viaja al índice. Sin `paises` en los filtros, los artículos de otro país
  bajan a la mitad del puntaje (no se excluyen): los que no son del país que
  nombra la consulta o, si no nombra ninguno, del país por defecto. Las páginas
  universales no se tocan, y con `paises` explícito todo sigue igual. Qué
  término nombra un país sale del corpus, no de una lista del motor: uno que
  está en al menos la mitad de los artículos de ese país y cuyos artículos son
  al menos en la mitad de ese país (en oba-docs: «chile», «sii», «dte», «caf»,
  «uruguay», «dgi», «cfe», «argentina», «arca», «afip»…), o uno raro en el
  sitio (en no más del 1,5 % de los artículos) que, contando sólo título y
  keywords, está únicamente en artículos de ese país y en no más universales
  que de país: marcas y conceptos locales, aunque estén en un solo artículo
  («abitab», «sistarbanc», «boleta», «timbraje», «sifere»). Las tres
  condiciones dejan afuera a las palabras comunes que por azar sólo aparecen
  en páginas de un país: sin título y keywords nombraban un país más de mil
  palabras del cuerpo («realice», «idealmente»), y sin la rareza, «casa», «red»
  o «instancia». Cada término se prueba exacto, después por las otras formas
  de su raíz («chileno» y «uruguayo» llegan como «chilena» y «uruguaya») y, si
  no está en ningún artículo, con la tolerancia del rescate de tipeo
  («Abitap»).
  La respuesta trae `paisesAplicados` y `paisElegidoPor` (`consulta` |
  `defecto`), y la description del parámetro `paises` lo explica cuando el
  índice declara el país. **Sin la declaración, nada cambia**: medido con el
  banco, 0 casos se mueven en las tres suites. Con `AR` en oba-docs,
  «facturación electrónica» (con y sin tilde) sube la página argentina del
  puesto 5 al 4, el set de ajuste pasa de 83 % a 87 % en el top 3 y el de
  validación queda igual (78 %), con «la pasarela de Abitap» en el puesto 2.
  Costo: una palabra rara que sólo está en el título o las keywords de páginas
  de un país lo nombra aunque sea común en el idioma («gratuita», «agua»: unas
  pocas decenas en oba-docs); en las suites no movió ningún caso.
- **config: `metadata.paisPorDefecto`** en el schema, y tiene que ser uno de
  `metadata.paises`.

## v0.25.0 — 2026-10-15

- **motor: el motor corre sin node (`@ingadhoc/docs-platform/motor`).**
  `crearMotor(crudo, { origin, audiencia })` recibe el `index.json` ya leído
  y devuelve `buscar`, `leer`, `mapa` y `seccionesConComodin` con la misma
  firma y la misma respuesta que el MCP. No importa `node:*` ni lee
  `process.env`, así que lo puede correr el buscador del sitio en el
  navegador: un solo criterio de búsqueda para el agente y la persona. Sin
  `origin`, las URLs quedan relativas al sitio.
- **indice: sólo la carga desde disco.** Lee el índice, toma `DOCS_URL` y
  `DOCS_AUDIENCE` del entorno y reexporta el motor: lo que exportaba antes
  sigue igual, más `crearMotor` y `construirIndice`. Cambio de detalle:
  `DOCS_URL` se lee al construir el índice y no en cada respuesta. Verificado
  sin diferencias con el golden set de oba-docs y con un test que compara
  `crearMotor` contra el MCP sobre los fixtures.

## v0.24.1 — 2026-10-14

- prebuilt: **`prebuilt-deploy` borra el artifact solo si la publicación salió
  bien.** Antes lo borraba siempre, y si Vercel fallaba por algo pasajero,
  «Re-run failed jobs» no encontraba el artifact y había que rehacer el build.
  Si falla, el artifact queda y vence solo en un día.

## v0.24.0 — 2026-10-05

- **[seguridad] prebuilt: el token de Vercel no convive con el código del
  repo.** Tres composite actions, para dos jobs. `.github/actions/prebuilt-build`
  corre sin token: escribe `.vercel/project.json` y `.vercel/.env.<target>.local`
  desde inputs (sin `vercel pull`), corre `vercel build --standalone`, el
  chequeo del sitio, rechaza symlinks y sube la
  salida como artifact de un día. `.github/actions/prebuilt-deploy` corre en
  otro job, sin checkout ni npm del repo: baja el artifact por id con el
  digest verificado, instala el CLI de Vercel desde un lockfile propio con
  `--ignore-scripts`, sube con `vercel deploy --prebuilt` y las metas
  `commitSha`, `commitRef` y `prId`, comenta la URL en el PR, corre el
  centinela en production y borra el artifact. `.github/actions/centinela`
  corre el centinela sin checkout. Se consumen por ref de GitHub, no por npm.
- **centinela: `--desde=<fecha>`** mide la antigüedad del commit esperado sin
  repo. Las actions lo usan con la fecha que da la API de GitHub.
- **centinela: lee el deployment que sirve el dominio** (`targets.production`
  del proyecto) y no el último deployment de producción READY. Después de un
  rollback o de un deployment sin dominio, el último no es el que se sirve.

## v0.23.0 — 2026-10-02

- **login-odoo: los previews de PR se abren con la sesión de producción.** Con
  `DOCS_DOMINIO_SESION` (por ejemplo `wiki.adhoc.inc`), la cookie de sesión se
  emite con `Domain=` y la ven los subdominios, como `pr-12.wiki.adhoc.inc`. El
  login de un subdominio no habla con Odoo: manda al login del dominio con la
  vuelta al preview, y el dominio completa el login con su `redirect_uri` ya
  registrado. Ya no hay que registrar en Odoo el alias de cada rama. El callback
  borra antes la cookie vieja del host, y el logout borra las dos. Sin la
  variable, o en un host fuera del dominio, todo sigue como antes.
- **[seguridad] login-odoo: `destinoSeguro` resuelve la URL como el browser.**
  Miraba el prefijo, y `?volver=/%09/otro.com` pasaba: el browser saca el tab y
  lee `//otro.com`, un redirect abierto después del login o del logout. Con un
  salto de línea, el logout respondía 500. Ahora la vuelta se parsea con `URL`
  y sale normalizada. Con dominio de sesión acepta también una URL `https` de
  ese dominio o de un subdominio suyo, sin usuario ni puerto; nada más.

## v0.21.0 — 2026-10-01

- **mcp: las `description` de `buscar`, `leer` y `mapa` dicen lo esencial en
  los primeros 600 caracteres.** Hay clientes que las cortan (Tuqui, a 600, en
  el último espacio antes del tope), y la de `buscar` tenía ~2.500: el corte
  caía antes de lo que el agente tiene que saber. Ahora arranca con qué hace la
  tool, que un hit no es fuente hasta leerlo, que `or-fallback` y
  `resultadosDebiles` piden verificar o reformular, que declinar es correcto y,
  si el corpus tiene eje o países, que filtre cuando la pregunta los nombra. El
  detalle va después, más corto (~1.600 caracteres en la combinación más
  cargada); la prosa de `paises` y `docSet` queda sólo en la description de su
  parámetro, que no se corta. Un test arma las descripciones para cada
  combinación de facetas, les aplica el corte de Tuqui y falla si alguna frase
  esencial queda afuera. Las `instructions` del server son de cada repo: hoy
  las tres miden menos de 600 (oba 309, odumbo 311, adhoc 554).
- **mcp: `mapa` acepta `seccion`, `page` y el eje.** Con `seccion` devuelve los
  artículos de esa sección con su `description`, paginados, como
  `mapa({ seccion })` del motor desde v0.18.0 (antes la tool no tenía
  parámetros, salvo `idioma`). Sin argumentos, la respuesta es la de siempre.
  `seccion` se describe con `config.filtros.seccion`, igual que en `buscar`, y
  un corpus con `filtros.seccion: false` no la ofrece en ninguna de las dos.
- **indice + mcp: `leer({ slug, ancla })` devuelve sólo esa sección**: del
  heading al siguiente de igual o mayor nivel, con `title`, `url`, `ancla` y
  `urlAncla`, y en `headings` los de adentro de la sección. Acepta el `id`,
  `#id` o la `urlAncla` entera. Fences y headings se leen con la regla de los
  builds: un fence cierra sólo con su mismo carácter y un largo igual o mayor,
  y un `## ` sin texto no es heading; el fragmento de `buscar()` usa la misma
  lectura. Un ancla que el artículo no tiene no es error: `encontrado: false`,
  `motivo: 'ancla-inexistente'`, las anclas que hay en `anclas` y el mismo
  contexto que una lectura normal (valor del eje, `elegidoPor`, idioma y su
  aviso). Los avisos se suman en `mensaje`, no se pisan. Sin `ancla`, igual
  que antes. Con el top 1 de los casos a ciegas, la respuesta de `leer`
  pasa de p50 8–9 KB (p90 hasta 62 KB) a p50 ~2 KB (p90 ≤ 3,6 KB), y todas
  las anclas de los hits se aislaron. **Opcional para el consumidor**: la ruta
  HTTP `GET /api/leer` vive en cada repo (tuqui-docs); para ofrecerlo, pasar
  `ancla: url.searchParams.get('ancla')` a `leer()`.
- **indice: `buscar()` devuelve 10 hits por página (eran 20) y cada hit trae
  sólo los headings principales.** Los del primer nivel bajo el título (h2, o
  h3 si no hay h2), hasta `HEADINGS_POR_HIT` (8); `headingsOmitidos` cuenta los
  que no vienen y `leer()` sigue trayendo todos. El deep-link de lo que matcheó
  ya viaja en `ancla`/`urlAncla`. Los headings eran entre el 25 y el 63 % de
  la respuesta. Medido con el banco contra v0.20.0: el tamaño de la respuesta
  baja a menos de la mitad en todos los sitios (casos a ciegas, p50: oba
  47 → 19 KB, odumbo 48 → 18 KB, adhoc 75 → 17 KB, tuqui 26 → 13 KB). El
  ranking no cambia: @1 y @3 iguales en las tres suites. El MRR baja hasta
  0,004 porque el banco lo cuenta sobre la primera página, y los casos que
  estaban en los puestos 11 a 17 ahora están en la página 2.
- bench: `correr.mjs` mide el tamaño de la respuesta de `buscar()` por caso
  (bytes del JSON que manda la tool MCP) y lo resume en promedio, p50 y p90,
  con tokens aproximados (bytes / 3,5); `--comparar` lo muestra antes y
  después.

## v0.20.0 — 2026-09-27

- **indice: un índice puede traer varios idiomas (`build.idiomas`,
  schemaVersion 2).** Aditivo: un índice sin idiomas se comporta exactamente
  como en v0.19.0 (verificado con el banco: la salida completa de `buscar`,
  `leer` y `mapa` es idéntica byte a byte en los índices de los cuatro sitios,
  el de tuqui-docs en castellano), y el parámetro `idioma` se ignora. Nadie tiene que tocar
  nada para subir el pin.
  - **Contrato.** `build.idiomas: { default, valores: [{id, label}] }`; cada
    artículo trae `idioma` y, si tiene traducción, `traduccion` (una clave que
    comparten sus versiones en cada idioma). El `id` lleva el idioma adelante
    (`es:*::slug`) porque el mismo slug puede existir en dos idiomas. Un
    índice con idiomas sale en **schemaVersion 2**: un motor ≤ v0.19.0 lo
    rechaza con "actualizá @ingadhoc/docs-platform" en vez de indexar los dos
    idiomas mezclados. Este motor lee 1 y 2, y tira si un índice declara
    idiomas en 1.
  - **Un MiniSearch por idioma**, cada uno con su analizador y sólo sus
    documentos: el castellano de un índice bilingüe rankea igual que un índice
    sólo en castellano. El ranking de v0.19.0 corre entero sobre el idioma
    elegido: su MiniSearch, su analizador, y el idf de la `cobertura` contado
    sobre los artículos de ese idioma. `buscar({ q, idioma })`, `leer({ slug, idioma })` y
    `mapa({ idioma })`; cada hit trae `idioma` y `traducciones: { en: { slug,
    url } }`. Sin `idioma`, `buscar()` lo detecta por las palabras vacías de
    la query y, si no hay señal, usa el `default`; la respuesta dice cuál
    corrió en `idioma` / `idiomaElegidoPor` (`pedido` | `deteccion` |
    `default` | `default-tras-deteccion`). La detección mira sólo palabras
    enteras —un identificador o una sigla (`in_invoice`, `on-premise`, `S.A.`)
    no cuenta— y pide una señal mínima (`SENAL_MINIMA_IDIOMA`: las palabras
    vacías de 1 o 2 letras valen media); si el idioma detectado da cero
    resultados y el `default` no, se usa el `default` y la respuesta trae
    `idiomaDetectado` y `mensajeIdioma`. El `idioma` pedido se normaliza igual
    que los del índice (`EN`, ` en`, `en-US` → `en`).
  - **`leer()` y los idiomas.** Con el slug de otro idioma devuelve su
    traducción y lo anuncia (`idiomaElegidoPor: 'traduccion'`); la traducción
    es la del grupo del artículo (mismo doc set y valor del eje; desde un
    artículo fuera del eje, la de la versión pedida o la del `default`), nunca
    otra con el mismo slug. Sin `idioma`, un slug que está en varios idiomas
    resuelve primero el eje: el del `default` si ahí el eje se resuelve, y si
    no, el primero en que se resuelva (`idiomaElegidoPor: 'eje'`). Un `idioma`
    que el índice no tiene da `idioma-inexistente` antes de mirar el slug, y
    las sugerencias de un slug inexistente son del idioma pedido.
  - **Analizador inglés mínimo** (`STOPWORDS_EN`, `reducirPluralEn`,
    `procesarTerminoEn`), sin stemmer, con el mismo criterio que el
    castellano, que no cambia. Un índice de un idioma puede elegirlo con
    `build.idioma: 'en'`; sin el campo sigue siendo castellano, y con un
    código sin analizador (`pt`) también, como en v0.19.0. **El inglés
    no tiene campo `raices`**: la raíz de v0.19.0 es castellana, y una
    variante mínima inglesa no movió ningún acierto en los casos en inglés.
    El prefijo desde 4 letras vale para los dos.
  - **Cambia un resultado de un índice existente:** el `index.json` en inglés
    de tuqui-docs (`--idioma=en`, que no está desplegado) declara
    `build.idioma: 'en'` y ahora se indexa con el analizador inglés. Con
    preguntas en inglés, contra v0.19.0: @1 90 % → 80 %, @3 95 % → 95 %
    (contra v0.18.0, @3 85 % → 95 %); con preguntas en castellano contra ese
    índice empeora, que es lo esperable: el analizador tiene que ser el de la
    pregunta. Medido con el banco (`bench/`).
- **mcp: las tools `buscar`, `leer` y `mapa` aceptan `idioma` cuando el índice
  trae varios idiomas.** Lo decide el índice (`mapa().idiomas`), como
  `paises` y `docSet`: en un índice de un idioma el parámetro no aparece en el
  schema, y si igual llega no pasa al motor.

## v0.19.0 — 2026-09-27

- **busqueda: la señal de "no hay nada bueno" para el agente.** Aditivo: no
  se quita ni se renombra nada, y `modo` sigue teniendo los mismos tres
  valores. Hasta acá la única pista de pertinencia del relleno OR era el
  `modo: "or-fallback"`, y no discriminaba: medido sobre los golden sets y los
  casos a ciegas de los cuatro sitios, cae ahí el 76 % de las preguntas en
  lenguaje natural que SÍ tienen respuesta en el top 3. Ahora:
  - **Cada hit trae `cobertura`** (0 a 1, con dos decimales): qué parte del
    peso de los términos de la query cubre, con el peso de cada término = su
    idf sobre los artículos que pasan los filtros. Vale 1 en `and` y en
    `rescate-de-tipeo`; en `or-fallback` va de 0,01 a 0,99, nunca se muestra
    como 0 ni como 1. Un término cuenta como cubierto por la palabra o por su
    raíz (la raíz, sólo si coincide en el campo de raíces: un prefijo de la
    búsqueda normal no la acredita), y una palabra que es a la vez la raíz de
    otro término de la query cubre los dos (`orden ordenar` resuelve en `and`
    con «Orden»).
  - **En `or-fallback`, `terminosAusentes`**: los términos de la query que no
    aparecen en ningún artículo filtrado (`cfdi`, `sifen`, `whatsapp`…).
  - **`resultadosDebiles: true`** cuando ningún resultado cubre el 33 %
    (`COBERTURA_DEBIL`): se mira la cobertura MÁXIMA de todos los resultados
    —no la del 1º, que puede cubrir poco con el que cubre más en el 2º
    puesto—, y se compara la misma cobertura redondeada que muestra el hit.
    Trae una `nota` propia que dice cuánto cubre el que más cubre y nombra los
    ausentes. El umbral se eligió con los casos a ciegas: marca 11 de sus 16
    consultas sin respuesta y el 13 % de las que sí la tienen en el top 3; con
    los golden sets sumados, 16 de 34 y el 10 %. De las 18 que no marca, 6
    resuelven en `and` (la señal no corre ahí, igual que antes) y el resto
    tiene la palabra en algún artículo. En un segundo set de validación (132
    casos que no se usaron para ajustar) marca 4 de 12 sin respuesta y el 9 %
    de las resueltas, hasta el 22 % en tuqui-docs: por eso la nota pide
    verificar y reformular, no declinar.
  - La `description` de la tool `buscar` lo explica en una oración.
- **busqueda: el relleno OR rankea por lo que cubre, no por cuánto cubre.**
  MiniSearch multiplica el puntaje por la CANTIDAD de términos que el artículo
  tiene, así que "no", "puede" o "cada" —en el 70-90 % del corpus— valían lo
  mismo que "cfdi", y las páginas largas y genéricas ganaban
  (`integraciones/proxy-blocking` y `legal/terms` en el top 3 de preguntas sin
  relación en tuqui-docs). En `or-fallback` ese multiplicador pasa a ser la
  `cobertura`. **El `score` de un hit cambia de escala, en `or-fallback` y
  también en `and`** (se suma el campo de raíces y se deshace el multiplicador
  de MiniSearch); quien lo compare entre versiones lo tiene que saber.
- **busqueda: en `and` el orden relativo también puede cambiar**, aunque todos
  cubran 1: las raíces suman puntaje y el prefijo de términos cortos ya no
  suma. Medido contra v0.18.0 en oba-docs (golden set y casos a ciegas,
  versión 19): de las 21 consultas que resuelven en `and` en las dos
  versiones, 8 cambian el orden de los hits que tienen en común y ninguna
  cambia el primero. Y `and` puede traer menos hits: `l10n_ar` pasa de 24 a
  14, porque «ar» ya no expande por prefijo.
- **busqueda: el prefijo sólo para términos de 4 letras o más**
  (`LARGO_MINIMO_PREFIJO`). Un término corto expandía a cientos de palabras
  ("i" → 635 en oba-docs, "in" → 414) y el puntaje de cada una se sumaba. Lo
  que se pierde es el prefijo de 3 letras (el único caso a ciegas que dependía
  de él bajaba del 1º al 6º con este cambio solo; con la cobertura pesada por
  idf vuelve al 1º).
- **busqueda: flexión liviana en un campo aparte.** Un campo `raices`, de peso
  0,5 (menos que el cuerpo), con la raíz (`raizDe`) de título, keywords,
  headings y descripción: `anulé`, `anular` y `anulación` llegan a `anul`. La
  raíz pesa menos que la misma palabra escrita igual, pero suma y puede
  reordenar hits (ver arriba). **No es el stemmer que se descartó en
  v0.13.0**, que iba en `processTerm` y competía con lo exacto.
  Con el cuerpo adentro se midió peor y quedó afuera. Consecuencia en el
  contrato: `modo: "and"` ahora quiere decir que el artículo tiene todos los
  términos **o su raíz** (`registré un cobro` resuelve en `and`; antes caía a
  `or-fallback`). La familia `flexion` de los casos a ciegas pasa de 63 % a
  89 % en el top 3 y `exacto` queda en 100 %.
- **busqueda: una sola búsqueda OR en lugar de AND y después OR.** El `and` son
  los resultados del OR que cubren todos los términos (la palabra o su raíz).
  Los hints de cero resultados ("sacando el filtro X hay N") cuentan con esa
  misma recuperación, raíces incluidas. La latencia por consulta queda igual (mediana 7,0 ms en
  oba-docs, 1,8 ms en tuqui-docs).
- **busqueda: `buscar()` sin `q` devuelve cero resultados** con el hint de
  la consulta vacía, en vez de tirar desde MiniSearch.
- **El costo, medido.** La carga del índice de oba-docs (1091 artículos) pasa
  de ~800 a ~950 ms por el campo nuevo, y el índice en memoria de 37,8 a 39,8
  MB. El `index.json` que emite el build no cambia: el campo se arma al
  cargar. Un índice construido afuera con `opcionesDelIndice()` y los
  artículos crudos no tiene raíces —el campo se calcula en el lector—; hoy no
  hay ninguno.
- **Lo que se midió y NO entró**, para que no se reintente sin datos nuevos
  (medido con el banco, `bench/`): el rescate de tipeo en el agente (con todo
  difuso rompe la familia `natural`, de 83 % a 69 %; limitado a consultas de 1
  o 2 términos gana un solo caso, `persepciones`, y contradice la decisión con
  test de que el agente reformula); ordenar el
  relleno primero por cobertura (baja 10 puntos); stopwords nuevas (`pero`,
  `ya`, `si`, `puede`, `cada`…), que no suman una vez que el relleno pesa por
  idf.

## v0.18.0 — 2026-09-25

- **busqueda: cada hit de `buscar()` trae `fragmento`, `ancla` y `urlAncla`.**
  Aditivo: no se quita ni se renombra nada. `fragmento` es un pedazo del
  CUERPO del artículo (≤ 280 caracteres, cortado en límite de palabra, con "…"
  en los bordes recortados y sin `**` ni links en crudo) alrededor de donde
  aparece la consulta; `ancla` es el `{id, text}` del h2/h3 bajo el que cae, y
  `urlAncla` la `url` con `#id`. Sirven para que el agente cite el lugar exacto
  y juzgue si el hit responde sin tener que `leer()` el artículo entero.
  - **Los términos son los que matcheó el motor**, no la query re-procesada:
    se leen de `match` de MiniSearch, así que la comparación es la misma
    (minúsculas, sin tildes, plural reducido, prefijo resuelto). Si ningún
    término matcheó en `body` —el match fue sólo en título, keywords o
    descripción— los tres campos vienen en `null`. También vienen en `null`
    si el término sólo aparece en la URL de un link: el fragmento muestra el
    texto del link, no su destino.
  - **Elige la ventana que junta más términos distintos**, no la primera
    aparición a secas: en la FAQ de tuqui-docs, `dos empresas claude` caía en
    la pregunta que nombra a Claude al pasar y no en la de dos empresas. La
    ventana que se puntúa es la misma que se devuelve, y siempre contiene el
    término: si no hay un espacio cerca del borde se corta por caracteres, sin
    partir nunca un par surrogate.
  - **El `id` del ancla sale de `headings` del índice**, no se recalcula: lo
    slugificó el build con las reglas de su sitio.
  - **Sólo para los hits de la página devuelta**, porque recorre el cuerpo; y
    sólo si el índice declara `build.conCuerpo: true`. Si no, los tres en `null`.
    El recorrido es lineal en el largo del cuerpo y en las apariciones del
    término, y los bloques de cada artículo se calculan una vez por proceso.
  - **Las respuestas de `buscar()` crecen.** Medido con 15 consultas contra
    los índices reales: oba-docs +29 % (unos 10 KB más por página de 20 hits;
    la más grande pasa de 40 a 51,5 KB) y tuqui-docs +39 %. Un consumidor con tope de
    tamaño por respuesta lo tiene que revisar antes de subir el pin.
- **indice: `mapa({ seccion })` lista los artículos de una sección.** Sin
  parámetro la respuesta es idéntica a la de v0.16.0 (hay un test que la
  compara contra la salida guardada). Con `seccion`: la cabecera de siempre,
  `seccion` y `articulos: [{slug, title, description, categoria, url}]` en el
  orden del índice —el que emite el build—, paginados de a 50 con `total`,
  `page`, `paginas` y `hayMas` como en `buscar()`. Con eje lista un solo
  valor: el que se pide (`version` / `project`) o, si no se pide, el `default`
  del corpus, anunciado con `elegidoPor: 'default'`; así el mismo slug no
  aparece una vez por versión. Cada artículo suma su valor. Una sección que no
  existe devuelve `articulos: []`, `motivo: 'seccion-inexistente'` y las
  secciones válidas en `sugerencias`, las más parecidas primero. El tool
  `mapa` del MCP no cambia: los parámetros los usan por ahora las rutas HTTP
  de los consumidores.

## v0.16.0 — 2026-09-17

- **busqueda: UN solo candidato se declara pobre.** `buscar()` devuelve una
  `nota` cuando queda un único resultado: con uno solo no hay con qué
  compararlo, puede ser la respuesta o el único que menciona esas palabras al
  pasar. La nota **acompaña** al resultado, no lo esconde. Sale de la tarea
  75201, y es la única señal de pobreza que se midió y separa: cuesta el 1,5%
  de las respuestas correctas (7 de 480 medidas sobre el corpus de oba-docs).
  Tres precisiones que importan al leer la nota:
  - **Dice "de los que pasan los filtros", no "del corpus".** `total` sale de
    una búsqueda ya filtrada por eje, sección y dominio, y la tool pide filtrar
    por eje siempre: el caso normal es que el corpus tenga varios y el filtro
    deje uno. Por eso la nota pide aflojar los filtros antes de concluir que no
    está documentado — muchas veces está, en otra versión.
  - **Corre en `and` y en `rescate-de-tipeo`, no en `or-fallback`.** El último
    ya trae su propia nota; el rescate difuso es evidencia más débil que el
    `and`, así que un único candidato ahí merece la misma advertencia.
  - **Es una capacidad del perfil**, `PERFIL.*.notaDePobreza`: encendida para
    el agente, apagada para la persona. La nota es prosa imperativa para un
    lector que la lee y puede actuar; para una persona la honestidad es la
    interfaz, no un párrafo. Es la primera nota que necesita el interruptor,
    porque es el primer caso alcanzable por los dos llamadores.
- **mcp-handler: el contrato de `buscar` dice qué NO significa `modo: and`.**
  Que la búsqueda vuelva en `and` quiere decir que hay artículos con todos los
  términos, no que respondan la pregunta — el match es léxico. La
  `description` ahora pide verificar pertinencia contra la `description` y los
  `headings` del hit, y —si ninguno de los que ve responde— mirar `hayMas` y
  `paginas` antes de concluir: la respuesta puede estar en una página que
  todavía no pidió o bajo otro valor de los filtros. Recién ahí contestar que
  la documentación no lo cubre, en vez de citar el más parecido. Va en el
  contrato y **no** en una nota en cada
  respuesta por dos razones: una advertencia en todas las respuestas es la que
  nadie lee, y le sacaría el contraste a la nota del `or-fallback`, que hoy sí
  significa algo.
- **busqueda: queda escrito en el código lo que el motor NO puede detectar.**
  No hay umbral que reconozca el match confiado y equivocado con 2+
  resultados: se midieron el `score` crudo, la BRECHA entre el 1º y el 2º y la
  COBERTURA de los términos en el título, y las tres se superponen con las
  respuestas correctas (la brecha suprime el 20,5% de las buenas en su corte
  más bajo). La razón es de fondo — las tres se calculan del match de palabras,
  y si el artículo responde la pregunta es una cuestión de significado. La
  medición completa está en `scripts/golden/consultas.json` de oba-docs, para
  que nadie la reintente.

---

## v0.15.0 — 2026-09-17

- **guard: verifica también los índices serializados, por vocabulario.**
  **NO lleva la etiqueta `[seguridad]`, y es a propósito.** Esa etiqueta sobre
  `guard` o `gate` bloquea el CI de los consumidores rezagados, y el bloqueo
  significa "estás expuesto hasta que lo adoptes". Hoy **ningún consumidor emite
  un índice serializado**, así que nadie está expuesto: el chequeo es preventivo
  para un artefacto que todavía no existe. El día que un corpus lo emita, ese
  cambio viene con su propio bump y ahí sí la etiqueta corresponde.
- **Qué cubre cada chequeo.** Las sondas son trigramas de palabras contiguas. En
  un índice serializado de MiniSearch los `storeFields` (title, description,
  headings, slug, url) viajan como texto contiguo y el escaneo de trigramas YA
  los cubre —medido: un índice armado desde el corpus interno le dispara 3
  frases—, pero **el cuerpo no**: va al `index`, que es un array de pares
  `[término, datos]`, o sea palabras sueltas sin orden. Ninguna sonda de tres
  palabras puede matchear ahí, y el cuerpo es el grueso del contenido. Los dos
  chequeos son complementarios.
- **El aserto es de SUBCONJUNTO: todo término del índice tiene que existir en el
  vocabulario del corpus público.** Un término de más es contenido que no se
  publica, o un emisor que no es este motor — las dos cosas cortan el deploy.
  Medido sobre el artefacto real: **0 términos de más** en el correcto, **148**
  en uno construido desde el corpus interno (de esos, 138 se identifican como
  provenientes del texto que el preprocesador borró, y el mensaje lo distingue).
- **Por qué de subconjunto y no "que no aparezca ningún término interno".** La
  primera versión restaba el vocabulario público de las sondas y buscaba los
  términos que quedaban. Andaba, y tenía dos agujeros que cierra el aserto
  nuevo: (a) aprobaba **en silencio** un índice emitido con otro `processTerm`,
  porque si el emisor tokeniza distinto ninguna comparación de igualdad podía
  matchear — la dirección de falla que el guard prohíbe; y (b) el vocabulario
  removido y el del índice se tokenizaban distinto, porque partir por
  `[^\p{L}\p{N}]` rompe `n°30712345678` en dos y MiniSearch lo deja entero:
  `cuit n°30712345678 interno` pasaba y el número suelto bloqueaba. Justo la
  clase —números, CUITs, IDs— que este chequeo viene a cubrir. **El tokenizador
  ahora sale de `MiniSearch.getDefault('tokenize')`**, o sea el mismo que usó el
  índice, y no de una regex nuestra.
- **Un índice que el guard no sabe leer CORTA, no se saltea.** Si declara
  `serializationVersion` y su `index` no tiene la forma esperada —por ejemplo
  porque cambió en una versión nueva de MiniSearch— falla con el motivo. Y si
  falta el corpus público con qué comparar, falla **con mensaje** y no con un
  stack trace crudo.
- **Cubre una clase que el enfoque léxico declara que no ve.** Buena parte de
  los términos que detecta son números, CUITs, IDs de Drive y hashes —
  exactamente lo que el docstring del guard anota como su límite (*"lo más caro
  de fugar es justamente lo que el enfoque léxico no ve"*).
- **Cero entradas nuevas.** El guard ya recibía el manifiesto de sondas y
  `api/_generated/index.json` (de hecho ya lo exigía con target docusaurus). Y
  la normalización sale del `procesarTermino` del motor, así que es **la misma**
  con la que se construyó el índice: no hay una segunda fuente que pueda
  divergir.
- **Se activa solo.** No depende de un nombre de archivo: cualquier `.json` del
  output que declare `serializationVersion` entra al chequeo. Hoy no hay
  ninguno; el día que un consumidor emita uno, queda verificado sin tocar el
  guard.
- **Costo:** el vocabulario público se tokeniza una sola vez y **sólo si aparece
  un índice serializado** (~1 s sobre 1087 artículos). Un build que no emite
  ninguno no paga nada, y el objeto parseado no se retiene más allá del chequeo.
- **motor: `opcionesDelIndice(build)` se exporta**, para que el preprocesador de
  un corpus construya EL MISMO índice que este motor lee. Hasta acá los campos,
  los boosts y los campos guardados eran constantes privadas: para usarlas había
  que copiarlas, y una configuración copiada diverge igual que el código copiado
  —es lo que ya pasó con la config del tema en tres repos—. Devuelve el objeto
  entero y no las constantes sueltas a propósito: exportarlas dejaría el
  ENSAMBLADO como un segundo lugar donde divergir, y alcanza con olvidarse el
  `processTerm` para que los dos índices tokenicen distinto, que no falla —
  devuelve otros resultados. `construir()` ahora la usa, así que hay una sola
  fuente y no dos que se puedan separar. **No es** el `OPCIONES_DE_INDICE` que se
  borró en v0.8.0: ese era para reconstruir índices de lunr y tenía cero
  consumidores.
- **El chequeo nuevo va por resta de conjuntos, y por eso puede ir por palabra
  suelta.** Para prosa este guard usa trigramas justamente porque una palabra
  sola del texto removido aparece legítimamente en texto público. Sobre un índice
  ese problema no existe: el vocabulario público es un conjunto computable y se
  resta exacto. Medido sobre oba-docs: 759 términos en el texto removido, 14.921
  en el corpus público, **139 distintivos**. Sobre el artefacto correcto, 0
  indexados; sobre uno armado desde el corpus interno, 138.
- **Cubre una clase que el enfoque léxico declara que no ve.** 60 de esos 139
  distintivos son números, CUITs, IDs de Drive y hashes — exactamente lo que el
  docstring del guard anota como su límite (*"lo más caro de fugar es justamente
  lo que el enfoque léxico no ve"*). Los dos chequeos son complementarios.
- **Cero entradas nuevas y cero parsers nuevos.** El guard ya recibía el
  manifiesto de sondas y `api/_generated/index.json` (de hecho ya lo exigía con
  target docusaurus). La tokenización usa el `procesarTermino` del motor, así que
  la normalización del chequeo es **la misma** con la que se construyó el índice:
  no hay una segunda fuente que pueda divergir.
- **Se activa solo.** No depende de un nombre de archivo: cualquier `.json` del
  output que tenga `serializationVersion` y un `index` en forma de pares entra al
  chequeo. Hoy no hay ninguno; el día que un consumidor emita uno, queda
  verificado sin tocar el guard.
- **Y sigue la regla dura:** si aparece un índice serializado y falta el corpus
  público con qué calcular el vocabulario, **corta el deploy**. "No pude
  verificar es FALLA, no aviso."
- **Costo:** el vocabulario público se tokeniza una sola vez y **sólo si aparece
  un índice serializado** (~1 s sobre 1087 artículos). Un build que no emite
  ninguno no paga nada.


---

## v0.14.0 — 2026-09-17

- **busqueda: el motor acepta un perfil por llamador.** `buscar()` toma
  `perfil`, y el paquete exporta `PERFIL.agente` y `PERFIL.persona`. Nace de la
  task 75112: este motor lo consulta un agente por MCP y —desde esa task—
  también una persona en el buscador del sitio, y **miden distinto**. Lo que a
  uno le sirve al otro le estorba, y está medido:
  - **Rescate de tipeo.** El fuzzy estaba apagado razonando sobre un LLM, que
    "reformula limpio y reintenta gratis". Una persona no reformula. Medido
    contra el índice publicado: `persepciones` daba **cero**. Con el perfil
    `persona` lo rescata, y con el artículo correcto primero.
  - **Relleno OR.** Cuando el AND da cero, el motor afloja a OR. Para el agente
    ahorra un viaje; para una persona, `l10n_ar_afipws timeout` devolvía **409
    resultados** de algo que no está documentado. Con el perfil `persona` da
    **cero**, que es la respuesta honesta.
- **El default es `agente`, así que NINGÚN consumidor cambia de comportamiento.**
  Los 447 casos que ya existían pasan sin tocar una línea.
- **El rescate de tipeo es ÚLTIMO RECURSO, y el orden es una decisión.** Corre
  sólo si la búsqueda exacta dio cero, y **antes** del relleno OR: ante un error
  de tipeo, "quisiste decir percepciones" le sirve más al lector que "todo lo que
  comparte alguna palabra". Medido: para `conciliacion bancria` el rescate da 26
  resultados y cae en el artículo correcto, contra 48 más ruidosos del OR.
  Prendido para toda consulta —no sólo cuando la exacta da cero— los candidatos
  difusos empujan para abajo a los exactos y rompía tres casos del golden set de
  oba-docs.
- **Un modo nuevo en la respuesta: `rescate-de-tipeo`.** Un consumidor que
  ramifica por `modo` lo tiene que ver. Los modos `and` y `or-fallback` no
  cambian.
- **[cambio observable] sale el export `FUZZY` y sale el campo `fuzzy` de la
  respuesta de `buscar()`**, reemplazados por `PERFIL` y por `perfil` en la
  respuesta: con perfiles, un booleano global dejó de tener sentido y el dato
  útil es cuál corrió. Verificado que ningún consumidor los importaba ni los
  leía.
- **Se declara, no se detecta, y lo ata quien inyecta el motor.** El perfil no se
  adivina por header ni user-agent —frágil en los dos sentidos— y no es un campo
  de la tool del MCP: si lo fuera, el LLM podría ponerlo mal. El handler recibe
  el motor inyectado y el sitio pasa `PERFIL.persona` desde su propio llamador.

---

## v0.13.0 — 2026-09-15

- **busqueda: el plural y el singular caen en la misma clave.** `procesarTermino`
  suma un reductor de plurales castellanos, compartido por el índice y la query
  como el resto de la normalización. Cierra una regresión que bloqueaba la
  migración del buscador humano al motor propio: `cobros` no encontraba
  «Registrar un cobro» y `facturas de clientes` no encontraba «Facturas de
  cliente», mientras el buscador del sitio sí los junta con su stemmer español.
  Medido contra el corpus publicado de oba-docs, las dos consultas pasan de
  ausentes a **primeras**.
- **No es un stemmer, y no queremos que lo sea.** Un stemmer español completo
  también recorta derivación y conjugación, y ahí fabrica fantasmas (`deseada`
  → `des` → `de`, que es justamente lo que le pasa al buscador del sitio).
  Esto cubre los dos mecanismos de plural del castellano y nada más: "+s" tras
  vocal, y "+es" tras consonante con una lista cerrada de terminaciones.
- **Medido sobre el vocabulario real** (12.444 términos del corpus publicado):
  2249 uniones plural/singular, 602 de ellas en los campos con boost; 12
  matches perdidos, todos formas verbales que nadie tipea buscando un plural
  (`funcione` → «funciones»); ninguna colisión de vocabulario real. Se
  descartaron tres variantes más agresivas, cada una con su medición — la peor
  era `-ces` → `-z`, que gana "veces" y rompe `enlaces`, `indices`, `balances`,
  `avances` e `invoices`.
- **El costo que sí tiene, sin taparlo:** la consulta `sobres` pasa a reducirse
  a `sobre`, que en este corpus no es relleno (8 títulos y 9 `keywords:` lo
  usan). El arreglo limpio sería mandar `sobre` a STOPWORDS y **no** se hace:
  quedó afuera a propósito y hay un test que lo fija. Está escrito en el
  docstring de `reducirPlural`, con la salida si algún día molesta.
- **No hay que reconstruir ningún índice.** `processTerm` se aplica cuando el
  motor carga el artefacto, no cuando el preprocesador lo emite: el artefacto
  no lleva índice serializado. Subir el pin alcanza para que el cambio llegue.
- **Beneficio lateral para el agente:** `terminosDe` queda reducido también, y
  el matcheo de los hints contra las ramas del mapa es `includes`, así que con
  el término en singular pega en más ramas.

---

## v0.12.1 — 2026-09-14

- **busqueda: el resalte de la búsqueda deja de confundirse con el Ctrl+F del
  navegador.** Los términos que el buscador pinta en el artículo no tenían
  ninguna regla de autor: quedaban con el `<mark>` del navegador, y en Chrome
  ese amarillo es el mismo system-color de su propio buscador. El lector no
  podía saber de dónde venía el color, y como el tema marca cada aparición del
  término sin techo y busca por subcadena, leía el artículo como si estuviera
  todo resaltado. Ahora el resalte usa `--ifm-color-primary` —el que cada sitio
  declara en su `custom.css`, así que los tres quedan con su identidad— con
  fondo tenue y una guía abajo en vez de bloque macizo.
- **busqueda: se evaluó apagar el fuzzy y NO se apaga.** Queda medido en el
  docstring de `lib/busqueda.cjs` para no volver a intentarlo: contra el índice
  publicado, apagarlo da resultados idénticos en 12 consultas bien escritas y
  deja CERO resultados en 5 de 6 con un tipeo (`persepciones`, `facturacon`,
  `nota de credto`...). Beneficio cero, regresión real.
- **busqueda: lo que este bump NO arregla, para que nadie lo lea como cerrado.**
  Sigue en pie que el orden de los resultados no lo decide el score (el tema
  acumula por consulta y ordena por inserción — de ahí sale el ruido que se le
  atribuye al fuzzy), que el reductor español sólo alcanza `mercadería` con la
  tilde puesta (sin ella queda otra clave, y lo que hoy salva esas consultas
  son los `keywords` sin tilde escritos a mano en el frontmatter, no el motor),
  y que no hay noción de frase. Ninguna de las tres se arregla con una opción
  del tema: se midieron todas. Queda en la tarea 73605.
- **docs: la atribución del motor de búsqueda apuntaba al ADR equivocado.**
  `lib/busqueda.cjs` y el README citaban el ADR 0007 (que es el aislamiento de
  `adhoc-docs` en repo y credenciales); el que dice que el motor de búsqueda es
  de la plataforma es el **ADR 0006**.
- **chore: el `package-lock.json` estaba en 0.9.0** y sin el bin
  `docs-centinela-produccion`. Queda al día.

---

## v0.12.0 — 2026-09-10

- **busqueda: el buscador del sitio se puede acotar por doc set.**
  `opcionesDelTema({ contextos })` recibe las rutas de las documentaciones que
  no son la default y el plugin les arma índice propio. Parado en el manual se
  busca en el manual; parado en las novedades, en las novedades — el mismo
  criterio que ya aplicaba la versión, en el otro eje del navbar. Sin
  `contextos`, la config es **exactamente** la de antes.
- **Por qué esto estuvo prohibido y por qué vuelve.** Hasta v0.7.1 los
  contextos estaban vetados con evidencia: el índice del contexto `19` tenía
  503 URLs del manual y CERO de `relacion`. La causa no era el mecanismo — era
  que `relacion` vivía FUERA del eje, así que sus URLs no empezaban con el
  segmento de versión. El ADR 0010 metió todo el contenido adentro del eje y esa
  causa desapareció. Queda el modo de falla genérico (un documento que no cae en
  ningún índice desaparece del buscador en silencio), y contra eso el consumidor
  verifica **cobertura** en su CI: la suma de los índices tiene que cubrir todo
  lo publicado.

---

## v0.11.0 — 2026-09-10

- **doc sets: varias documentaciones en un mismo corpus, opcional y aditivo.**
  Un corpus puede declarar `docSets` en su `docs.config.json` (ej. «Manual de
  usuario» y «Novedades de versión») y servirlas en el mismo sitio, con un
  selector en el navbar y con el buscador del MCP acotado a la que estés
  leyendo. Nace del ADR 0011 de `knowledge-management`: el contenido de
  transición entre versiones y el manual responden preguntas distintas, y
  mezclarlos hace que un agente cite una nota de cambio como si fuera el
  procedimiento vigente.
- **Un corpus que no los declara no se entera de nada.** Sin `docSets`: el
  schema no lo exige, la política no suma el filtro, el MCP no lo ofrece, el
  navbar no filtra y el selector no se dibuja. Verificado contra los tres
  corpus: los 415 casos previos pasan sin tocar una línea de sus configs.
- **No es un segundo eje.** `diseno-eje.md` §7 anticipó que el día que hiciera
  falta `project × version` la salida sería `schemaVersion: 2` con `ejes`
  plural. Esto NO es ese caso y conviene no leerlo así: un doc set no
  discrimina el mismo contenido por otra dimensión, agrupa secciones distintas.
  El eje sigue siendo uno por corpus y `TIPOS_DE_EJE` no se toca.
- **Sin comodín, al revés que `paises`.** Todo artículo pertenece a exactamente
  un doc set, así que la ausencia del campo no significa «todos»: significa que
  el build no lo clasificó. Copiar el comodín de `paises` haría que las
  novedades de versión aparezcan en toda búsqueda del manual, que es justo lo
  que la feature evita. `tests/doc-sets.test.mjs` lo protege.
- **`buscar()` avisa cuando mezcla documentaciones**, como ya avisaba cuando
  mezcla valores del eje, y por el mismo motivo: el error de atribución es caro.
  Los dos avisos conviven.
- **`leer()` no cambia.** Un doc set agrupa secciones y la sección es el primer
  segmento del slug, así que dos doc sets no pueden compartir uno: el `id` sigue
  siendo `${eje}::${slug}` y la regla de desambiguación sigue siendo una. El
  índice lo verifica al construirse y falla con la causa (MiniSearch ya
  rechazaba el id duplicado, pero su mensaje no dice dónde mirar).
- **navbar: `custom-selectorDeDocumentacion`** y un wrapper de `NavbarItem` que
  esconde los links de las secciones que no son del doc set activo. Un item sin
  `docSet:` se dibuja siempre.
- config: coherencia nueva — ids de doc set repetidos, una sección declarada en
  dos doc sets, y más de un `default`.

---

## v0.10.0 — 2026-09-04

- **centinela: `docs-centinela-produccion`, el binario que responde si el sitio
  publicado está en el commit que dice la rama.** Nace de un incidente:
  `docs.adhoc.inc` estuvo cinco horas atrás de `main` con todo el CI en verde
  —Vercel había dejado el deploy en `BLOCKED` porque el autor del commit no
  tenía seat en el team, un deployment bloqueado nunca arranca, `vercel deploy`
  no volvió nunca, y los once merges siguientes se encolaron detrás del
  `concurrency` y se cancelaron entre sí—. **Un CI verde no significa
  publicado**, y hasta ahora nada sabía la diferencia. Se corre después de
  deployar (`--sha=$GITHUB_SHA --tolerancia=0`) y desde un cron o un push a
  main (sin `--sha`: compara contra el HEAD del checkout). Los ids salen del
  entorno que el job ya tiene para deployar, así que no hay una segunda copia
  que se desincronice. Además chequea que el deployment **no** traiga metas
  `githubCommit*`: son las que Vercel arma resolviendo el autor del commit, y
  su reaparición avisa que el bloqueo por seats volvió a estar armado antes de
  que trabe la cola.

---

## v0.9.0 — 2026-09-04

- **mcp-handler: la prosa del comodín la enciende el CONTENIDO medido, no una
  declaración del config.** `secciones.fueraDelEje` dejó de leerse. En su lugar
  el motor expone `seccionesConComodin()`, que devuelve las secciones con
  artículos sin valor de eje. Por qué: una declaración no se entera de que el
  contenido se movió. Es literalmente lo que pasó — `relacion` entró al eje en
  la #73556, el campo quedó declarado, y las tools siguieron anunciando
  artículos `version: null` que ya no existían hasta la v0.8.1.
- **indice: `seccionesConComodin()`, export nueva.** Mide sobre los ARTÍCULOS,
  no sobre `mapa[].ejeValores`. El campo `eje` del artículo es contrato del
  motor —es el que filtra `buscar()` y desambigua `leer()`—, mientras que
  `mapa` lo arma el build de cada consumidor y los tres lo arman distinto: oba
  mete el `null` en el Set, odumbo lo filtra con un `if` y sólo emite el campo
  si el corpus es versionado, y adhoc escribe `ejeValores: [a.eje]` con otra
  semántica. Derivar de ahí era cambiar una declaración que se pudre por un
  agregado que ya divergió.
- **Devuelve vacío sin comodín, y eso incluye dos casos que parecen iguales y
  no lo son:** con eje `project` un artículo sin valor no es contenido cross,
  es un artículo mal emitido; y con eje `none` TODOS los artículos vienen sin
  valor —es el caso de odumbo-docs— y no hay eje del que ser la excepción.
- **config: `secciones` SALE del contrato. Es el único breaking de esta
  versión.** `fueraDelEje` era su única propiedad y ya no la lee nadie, así que
  se va la clave entera: con `additionalProperties: false`, un
  `docs.config.json` que todavía la declare ahora **falla al validar** en vez
  de que se la ignore en silencio, que es lo que corresponde cuando lo que
  declaraba pasó a medirse. Verificado antes de sacarla: no la declara ninguno
  de los tres corpus. Si tu repo la tiene, borrá esas dos líneas.
- **Para el consumidor: ninguna otra acción.** `crearMcp()` no cambia de firma
  y el índice que ya emitís trae el campo `eje` por artículo, que es de donde
  sale la medición. No hay que regenerar nada.

## v0.8.2 — 2026-09-04

- **[seguridad] drift-check: la etiqueta `[seguridad]` en negrita no se
  detectaba, y el bloqueo llevaba cuatro meses apagado.** `deSeguridad`
  filtraba con `/^\[seguridad\]/i` sobre el ítem crudo; el parser saca el
  `- ` del bullet y nada más, así que desde la v0.5.0 —cuando este archivo
  empezó a escribir todos los ítems en negrita— `**[seguridad] gate: …` dejó de
  empezar con `[` y ningún ítem matcheó. Medido con `pineado: v0.4.1`: decía
  `0 de seguridad, 0 bloqueantes` cuando eran **7 y 3**. Los tests no lo veían
  porque el fixture usaba texto plano, la única forma que este archivo ya no
  usa; ahora está en negrita y sin el fix fallan cuatro. La etiqueta se busca
  sobre el ítem sin su énfasis de markdown.
- **Subí el pin y mirá lo que el check no te dijo en cuatro meses.** Al adoptar
  esta versión, un consumidor rezagado va a ver de golpe los `[seguridad]` que
  se le venían acumulando. Si te bloquea por `[seguridad] guard: bin nuevo
  docs-podar-static` (v0.7.1), el bloqueo es correcto: sin ese bin el build
  copia `static/` entero.

## v0.8.1 — 2026-09-04

- **mcp-handler: la prosa del comodín ahora la enciende el contenido en las
  TRES frases, no en una.** La v0.8.0 apagó la frase `CROSS-VERSION` de la
  `description` de `buscar()` cuando el corpus no declara
  `secciones.fueraDelEje`, con el argumento de que una tool que ofrece un
  filtro sin contenido detrás miente. Quedaron encendidas las otras dos, que
  dicen lo mismo en el lugar donde el LLM mira cuando arma la llamada: la
  `description` del parámetro `version` de `buscar()` ("los artículos que
  aplican a todas las versiones (`version: null`) pasan igual") y la de
  `leer()` ("un artículo que aplica a todas las versiones se devuelve para
  cualquiera que pidas"). Medido en el MCP de oba-docs en producción: cero
  artículos con `version: null` y las dos frases igual anunciándolos.
  Ahora las tres salen y se van juntas, con la misma condición.
- **mcp-handler: nada de esto toca el motor.** El comodín sigue encendido —un
  artículo con `eje: null` sigue pasando cualquier filtro— y el parámetro
  `version` sigue expuesto igual. Es prosa, no capacidad.
- **mcp-handler: cómo se recuperan las tres frases.** Con `cross` encendido, o
  sea cuando el corpus declara `secciones.fueraDelEje` **y su adaptador lo
  reenvía a `crearMcp`**. Los tres consumidores de hoy tienen `cross` en null:
  oba dejó de reenviar `secciones` en la #73556, adhoc va por eje `project` y
  odumbo no tiene eje. Volver a ponerlo en `docs.config.json` no alcanza —
  también hay que tocar el `docs.mcp.config.mjs` del repo.
- **mcp-handler: cada override pisa SU superficie, y eso no cambió.**
  `eje.describeBuscar` / `eje.describeLeer` pisan la `description` del
  parámetro; `eje.cross` pisa la frase del cuerpo de `buscar()`. Son dos
  overrides distintos: pisar uno no apaga el otro. Y ninguno de los tres es
  una clave de `docs.config.json` —el `eje` del schema tiene
  `additionalProperties: false`— sino del objeto que el adaptador
  `docs.mcp.config.mjs` le pasa a `crearMcp`.

---

## v0.8.0 — 2026-09-02

- **indice-fuera-del-eje: se borra el bin `docs-indice-fuera-del-eje` y su
  módulo.** Sacalo del `buildCommand` y del CI antes de subir el pin: el bin ya
  no existe y `npx docs-indice-fuera-del-eje` va a fallar el build.
  El paso existía para un problema que dejó de tenerse: el plugin del buscador
  asocia el contenido SIN versionar a la versión última, así que una sección
  fuera del eje quedaba invisible parado en una versión vieja, y este
  post-proceso la sumaba al índice de cada versión sobre el artefacto ya
  construido. El único corpus que tenía contenido fuera del eje era oba-docs con
  `relacion`, y por la #73556 `relacion` pasó a vivir DENTRO de cada versión: ya
  no hay contenido que aplique a todas, en ningún repo. Un paso de build que
  siempre es no-op es un paso que nadie va a revisar el día que empiece a
  romper. Si un corpus vuelve a necesitar contenido fuera del eje, esto vuelve
  desde el historial —el módulo estaba entero y testeado— o, mejor, se arregla
  upstream, que es donde su propio docstring decía que iba el fix.

- **config: `secciones.fueraDelEje` SIGUE siendo válido en el schema.** No hay
  nada que coordinar de este lado: el campo se acepta igual, con la misma
  semántica de contrato (los artículos de esas secciones aplican a todos los
  valores del eje). Un repo puede sacarlo de su `docs.config.json` cuando le
  quede sin uso, o dejarlo, y el validador no se queja en ninguno de los dos
  casos.

- **mcp-handler: la prosa CROSS-VERSION de `buscar()` ahora la enciende el
  contenido, no el tipo de eje.** Con eje `version` y `secciones.fueraDelEje`
  vacío o ausente, la `description` de la tool anunciaba igual "la única
  excepción son los artículos CROSS-VERSION (…): aparecen bajo cualquier filtro
  y vienen con `version: null` en el hit" — una excepción sin un solo artículo
  detrás. Es el mismo criterio con el que este paquete apaga el eje de odumbo y
  el `modules` que nadie declara: una tool que ofrece un filtro sin contenido
  detrás miente. El comodín del MOTOR no se toca: un artículo con `eje: null`
  sigue pasando cualquier filtro, porque es una capacidad del motor y no
  depende del campo de config.

- **busqueda: `opcionesDelTema()` no necesita argumentos.** `docsRouteBasePath`
  pasa a tener default `['/']`, que es lo que tienen los tres repos ahora que
  nadie monta un segundo plugin de docs; el parámetro sigue existiendo para el
  corpus que alguna vez lo necesite. Podés simplificar la llamada del
  `docusaurus.config.js` a `opcionesDelTema()`. Se va también la constante
  `OPCIONES_DE_INDICE`, que sólo existía para que el bin borrado reconstruyera
  índices lunr con el mismo pipeline que el tema: cero consumidores.
  Lo que NO se va es la decisión de no usar `searchContextByPaths` — sigue
  vigente y sigue documentada acá. Nota honesta: el bin borrado era además lo
  que DETECTABA su reaparición (fallaba el build si encontraba el índice
  partido por contexto); esa red se pierde, y la decisión queda sostenida sólo
  por tener una única fuente de las opciones del tema.

- **README: se reemplaza la sección "El buscador y el contenido fuera del eje"
  por "El buscador del sitio"**, con lo que sigue siendo cierto.

---

## v0.7.1 — 2026-09-02

- **[seguridad] guard: bin nuevo `docs-podar-static`, para el `buildCommand`.**
  El guard de fuga mira TEXTO en los artefactos del build, y una captura de
  pantalla no tiene texto que grepear: las imágenes nunca se verificaron. Y sí
  se filtran. Docusaurus copia `static/` entero a la salida ADEMÁS de emitir las
  imágenes procesadas en `assets/images/`, así que cada imagen se publica dos
  veces, y la copia cruda se publica **exista o no una página que la muestre**.
  Una captura referenciada solo desde un bloque `:::interno` no aparece en
  ninguna página pública y aun así queda servida bajo `/img/…`. Se detectó con
  casos reales en un repo consumidor; el detalle y su remediación están en la
  task interna, porque este repo es público.

  El bin saca de la salida los archivos de `static/` que **ningún** artefacto
  del build referencia. La regla es sobre el artefacto emitido y no necesita
  saber qué es "interno": no se parsea el árbol fuente, que es el error que
  `lib/guard-fuga.mjs` documenta en su decisión de diseño 2 (dos parsers del
  mismo formato divergen, y cuando divergen dejan pasar justo la fuga). Va en el
  `buildCommand` **antes** del guard:

      … && npx docs-podar-static --salida=site/build && npx docs-guard-fuga …

  De paso baja el peso del deploy: en un manual con años de capturas, la copia
  cruda de `static/img` es casi toda material que ninguna página muestra.

  **Al adoptarlo, verificá el reporte del bin la primera vez.** Dice cuántos
  archivos conservó y cuántos borró; si el número de borrados es sospechosamente
  alto para tu repo, corré `--dry-run` antes. El modo de falla es una imagen
  rota en el sitio, visible pero en producción.

  Ojo con una referencia que no es obvia: el índice para agentes
  (`agente/md/*.md`, lo que sirve el MCP) lleva las rutas ORIGINALES de las
  imágenes, no las hasheadas del HTML. Es lo único que mantiene viva la copia
  cruda de una imagen pública, y por eso el escaneo incluye `.md`. Si tu repo
  emite parte de ese índice FUERA de la salida —`api/_generated`, como el
  `--extra` del guard— pasalo en `--extra` o vas a perder esas imágenes del
  lado del agente con el sitio viéndose bien. `--salida` no sirve para eso: es
  la raíz de lo que se poda, no solo de lo que se escanea.

  Se compara por RUTA, no por nombre de archivo: dos capturas homónimas en
  carpetas distintas (`captura.png`, `1.png` — lo normal en un manual) no se
  salvan entre sí. Cuando una referencia no trae directorio y el nombre está
  repetido, el archivo se conserva y sale listado en el reporte, porque ahí no
  hay forma de saber a cuál apuntaba.

---

## v0.7.0 — 2026-09-02

- **busqueda: la configuración del buscador pasa a la plataforma
  (`@ingadhoc/docs-platform/busqueda`).** Vivía copiada en el
  `docusaurus.config.js` de cada repo y había divergido: oba-docs partía el
  índice con `searchContextByPaths` y adhoc-docs documentaba en un comentario
  por qué no lo hacía. Además de la higiene hay una razón dura: el
  post-proceso de abajo reconstruye índices lunr y tiene que hacerlo con el
  mismo idioma y pipeline que usó el build — con dos configuraciones separadas,
  el día que una cambie el índice reconstruido busca distinto que el original.
- **indice-fuera-del-eje: bin nuevo `docs-indice-fuera-del-eje`, para el
  `buildCommand`.** El contrato declara que los artículos de
  `secciones.fueraDelEje` "aplican a TODOS los valores del eje". El MCP lo
  cumplía; el buscador del sitio no, y no por su culpa: Docusaurus emite un
  índice por versión y asocia el contenido sin versionar a la versión ÚLTIMA,
  así que parado en una versión vieja la sección no existía. Medido en
  producción: `/18/search-index.json` tenía 468 URLs de la 18 y CERO de
  `relacion` — buscar "seguridad en la nube" desde la 18 daba cero resultados.
  El bin lo corrige sobre el artefacto ya construido, y **falla el build** en vez
  de escribir un índice dudoso: si el artefacto no es el que sabe leer (índice
  partido por contexto, formato del plugin cambiado, una sección que dejó de
  emitirse —chequeada **por sección**, no sobre el total), si reconstruir el
  índice de una versión sin tocarlo no reproduce el archivo del build (o sea que
  las opciones del buscador del sitio y las de la plataforma divergieron), o si
  los ids de los documentos colisionan entre índices (que haría que el buscador
  muestre la página equivocada, sin ningún error). Es **no-op** sin eje `version`, con un solo valor de eje, o sin
  secciones fuera del eje: entra al `buildCommand` de los tres repos aunque hoy
  solo lo necesite oba-docs.

  Va DESPUÉS del build y ANTES del guard de fuga:

  ```
  npm --prefix site run build \
    && npx docs-indice-fuera-del-eje --salida=site/build \
    && npx docs-guard-fuga --salida=site/build
  ```

---

## v0.6.3 — 2026-09-01

- **drift-check: un lockfile desalineado con el `package.json` ahora BLOQUEA**,
  en vez de avisar. Un pin atrasado es un riesgo diferido; un lock desalineado
  es que lo que se deploya no es lo que el repo declara — y el CI lo bendice
  igual. Pasó: los tres repos subieron el pin a v0.6.0 editando el lock a mano,
  el lock siguió resolviendo v0.4.1, y producción se deployó con la versión
  vieja con todo en verde. El mensaje ahora dice el `npm install` exacto, porque
  editar la línea a mano no re-resuelve el paquete.
- docs: `docs/login-con-odoo.md` suma **cómo se prueba un cambio de auth** —
  ningún preview de PR ejerce el login, qué clase de error es invisible para la
  suite y por qué, la batería de `curl` sin browser, y las dos pruebas que sí
  necesitan a una persona.

---

## v0.6.2 — 2026-09-01

- **[seguridad] login-odoo: `puertaLogin`, `puertaCallback` y `puertaLogout` —
  las tres rutas listas para montar, como objetos con `fetch`.** El pegamento
  de los repos exportaba una función pelada, y Vercel entonces la invoca al
  estilo Node con `(req, res)`: `request.headers.get` no existe, `request.url`
  es relativa, y las tres rutas contestan 500 — el sitio interno queda sin
  acceso humano, que es lo que pasó en producción. Un objeto con `fetch` es lo
  único que hace que llegue un `Request` web. Es la misma forma que ya usaba
  `mcp-handler`, que por eso nunca tuvo el problema.

  El consumidor pasa a `export { puertaLogin as default } from
  '@ingadhoc/docs-platform/login-odoo';`. Que la forma viva en el paquete y no
  en el pegamento de cada repo es para que el próximo sitio no lo redescubra.

---

## v0.6.1 — 2026-09-01

- **[seguridad] login-odoo: las tres rutas de la puerta devolvían 500 en
  producción.** En el runtime de la función, Vercel pasa `request.url` como
  RUTA RELATIVA (`/api/auth/login?volver=%2F`), no como URL absoluta, así que
  `new URL(request.url)` tiraba `ERR_INVALID_URL`. En el edge la misma
  propiedad viene absoluta: por eso el gate mandaba a loguearse y el login
  contestaba 500 — nadie podía entrar, y el sitio interno quedaba sin acceso
  humano. Se ve solo corriendo en Vercel; el `Request` estándar no deja
  construir una url relativa, así que la suite no podía verlo. Ahora hay un
  `urlDelPedido()` que arma la URL absoluta desde los headers del proxy, y un
  test que construye el pedido con la forma que llega de verdad.
- login-odoo: el host del proxy (`x-forwarded-host`) gana sobre el que traiga
  `request.url`, donde puede venir el host interno del hosting. El
  `redirect_uri` tiene que ser el público o Odoo no lo reconoce.

---

## v0.6.0 — 2026-09-01

Cierra dos agujeros del login de la v0.5.0 —encontrados revisando el PR antes de
mergearlo— y saca la credencial compartida. Es el final de la task 72391: a la
documentación interna se entra con el usuario de Odoo, y no hay otra forma.

- **[seguridad] sesion: el propósito va adentro de la firma (`typ`), y
  `verificarSesion()` exige cuál espera.** Con el mismo secreto se firmaban dos
  cosas —el intento de login y la sesión— y una firma válida no decía para qué
  se emitió. Como `/api/auth/login` pasa sin credencial (tiene que pasar),
  cualquiera desde internet pedía esa ruta, se quedaba con la cookie del intento,
  le cambiaba el nombre a `docs_sesion` y entraba a toda la documentación
  interna: sin pasar por Odoo, sin ser nadie y renovable indefinidamente.
  Reproducido antes del fix. Una cookie sin `typ` tampoco vale: fail-closed.
- **[seguridad] login-odoo: `userinfo` pasa a ser la autorización, no un
  adorno.** `oauth.provider.client` no tiene ningún campo para restringir quién
  puede autorizar un cliente, así que cualquiera que pueda loguearse en nuestro
  Odoo completaba el flujo — incluidos los ~4200 usuarios portal activos, que
  son clientes. El filtro vive ahora en el scope (**`DOCS_ODOO_SCOPE`**, nueva y
  obligatoria, sin default): un `oauth.provider.scope` sobre `res.users` con un
  `ir.filters` de `share = False`, que hace que `userinfo` conteste `{}` para
  todo el que no sea interno. Una respuesta vacía es un NO. Odoo caído es 502 y
  no deja sesión: ante la duda no se abre. El usuario archivado queda afuera,
  que es lo correcto.
- **[seguridad] gate: se fue la credencial compartida.** `DOCS_AUTH_PASSWORD`,
  `DOCS_AUTH_USER`, el challenge `Basic` y `REALM_DEFAULT` no existen más, y con
  ellos las dos cosas que la credencial no podía dar: saber quién entró, y que
  rotarla alcanzara (cada deployment viejo seguía accesible con el secreto de su
  época). El fail-closed pasa a ser sobre `DOCS_SESION_SECRET`.
  **No queda break-glass, a propósito**: un segundo camino que abre todo es lo
  que se vino a sacar. Si Odoo no responde, la documentación interna no se sirve
  a humanos. Las máquinas no dependen de esto — el MCP y los estáticos con
  Bearer siguen andando con `DOCS_MCP_TOKENS`, y ese fail-closed por capa está
  fijado por tests.
- **login-odoo: el `redirect_uri` sale del host del request y `DOCS_SITIO_URL`
  desaparece.** Una variable con la URL del sitio solo podía decir dos cosas: lo
  mismo que el host real —y entonces sobra— o algo distinto. Lo segundo rompía
  los previews: quien abría un preview de PR se logueaba, Odoo lo devolvía al
  callback de PRODUCCIÓN y terminaba ahí, con la cookie en el dominio de
  producción, sin enterarse de que nunca vio el preview. Ahora cada deployment
  pide volver a sí mismo. Como la lista de `redirect_uri` la valida Odoo, un
  host que no esté registrado falla con un error de Odoo a la vista en vez de
  mandar a alguien a otro sitio en silencio — y habilitar un preview es agregar
  su URL al client.
- login-odoo: `/api/auth/logout` — tercera ruta de puerta. Borra la cookie y
  nada más; no cierra la sesión de Odoo. Es para la máquina prestada, no para la
  baja de alguien: eso lo hace archivar el usuario en Odoo, que corta el próximo
  login y vence la sesión viva en menos de 12 h.

**Para el consumidor:** además del `await` de la v0.5.0, hay que configurar
`DOCS_SESION_SECRET` y las `DOCS_ODOO_*` en el proyecto de Vercel **antes** de
subir el pin — sin `DOCS_SESION_SECRET` el sitio interno devuelve
503. `DOCS_AUTH_PASSWORD` y `DOCS_AUTH_USER` se pueden borrar: ya no las lee
nadie.

---

## v0.5.0 — 2026-09-01

Entrar a la documentación interna con **el usuario de Odoo** en vez de la
credencial compartida (task 72391). El gate sigue siendo el mismo y sigue
cubriendo todas las rutas: lo que cambia es la función de chequeo.

- **[seguridad] gate: `decidir()` ahora es `async` y hay que `await`-earla.** Es
  un cambio incompatible y silencioso si no se adopta: sin el `await`, el
  middleware devuelve una promesa donde el runtime espera una respuesta, y un
  sitio interno puede terminar sirviendo contenido sin gate. El pegamento de cada
  repo consumidor pasa a `export default async function middleware(request)` +
  `await decidir(...)`. Una línea por repo, y no es opcional.
- gate: acepta una **cookie de sesión firmada** (`DOCS_SESION_SECRET`). Con
  sesión válida pasa; sin ella, a una persona navegando la manda al login
  (302) y a una máquina le contesta 401 sin challenge `Basic`.
- gate: `RUTAS_DE_PUERTA` — `/api/auth/login` y `/api/auth/callback` pasan sin
  credencial, porque una puerta cerrada con llave desde afuera no se abre. Es
  una **lista exacta**, no un prefijo: con `/api/auth/*` alcanzaría agregar un
  archivo en esa carpeta para publicar sin gate. Hay un test que la fija.
- gate: la credencial compartida sigue valiendo mientras `DOCS_AUTH_PASSWORD`
  esté configurada, y es el break-glass para cuando Odoo no responda. El
  fail-closed ahora es sobre las dos variables: sin ninguna, 503.
- sesion: nace `@ingadhoc/docs-platform/sesion` — firma y verifica la cookie con
  WebCrypto (HMAC-SHA256), con la expiración adentro de la firma. Apto edge.
- login-odoo: nace `@ingadhoc/docs-platform/login-odoo` con `manejarLogin` y
  `manejarCallback`, el ida y vuelta OAuth2 contra `oauth_provider` de OCA. Se
  llama así y no `oidc` porque ese módulo es OAuth2 pelado: sin discovery, sin
  JWKS y sin `id_token`.
- login-odoo: **la identidad sale de `odoo_user_id`, que ya viene en la
  respuesta del token**, no de `/oauth2/userinfo`. Ese endpoint arma su
  respuesta con un `search` sobre `res.users`, que excluye los archivados, y con
  un usuario archivado devuelve `{}` y HTTP 200: el login se caería con una
  sesión válida en la mano. El email y el nombre se piden aparte y son
  opcionales.
- login-odoo: el destino de vuelta se valida contra rutas protocol-relative
  (`//otro.com`, `/\otro.com`), que convertirían al login en un trampolín.

---

## v0.4.1 — 2026-08-25

- docusaurus-plugin: el import de `@docusaurus/plugin-content-docs/client` del badge de países no resolvía con `npm ci` (el paquete vive en el node_modules de la raíz del consumidor y Docusaurus en `site/node_modules`); el plugin ahora lo alias-ea resolviéndolo desde el siteDir. Localmente el hoisting lo tapaba — en CI rompía el bundle entero.

---

## v0.4.0 — 2026-08-25

El widget de chat de Tuqui deja de ser una implementación inline de un sitio y
pasa a ser una función del paquete. La convención queda cerrada: **cualquier
sitio de la plataforma lo embebe declarando `TUQUI_EMBED_ID` en su proyecto de
Vercel** — si está, se agrega; si no está, no existe.

- tuqui-embed: nace `@ingadhoc/docs-platform/tuqui-embed` con `tuquiEmbedScripts(env = process.env)`, que devuelve el array para el campo `scripts` de `docusaurus.config.js`: `[]` sin la variable, y un solo `{ src: 'https://tuqui.com/embed.js', defer: true, 'data-embed-id': <id> }` con ella. Sin default: prender el chat es una decisión del proyecto de Vercel, no algo que arrastre un build local, el build interno o un fork.
- tuqui-embed: **sin `data-color`**. El estilo lo gobierna Tuqui, que es el único lugar donde se cambia sin redeployar tres sitios; un data-attribute por sitio era la copia forkeada del ADR 0007 otra vez. El sitio que ya lo tenía inline lo pierde en el mismo movimiento.
- tuqui-embed: el id se **valida contra la forma UUID** y el build **aborta** con mensaje explícito si viene malformado. No es paranoia de más: esto corre en el `buildCommand` de sitios públicos y el valor se interpola dentro de un tag `<script>` de todas las páginas — un espacio, una comilla o un `"><script` en la variable de entorno es inyección de markup. Una variable ausente, vacía o con solo espacios no es un error: es el caso "sin widget".
- README: sección *Widget de Tuqui* con el import **que funciona de verdad** desde un `docusaurus.config.js` CJS (`require('@ingadhoc/docs-platform/tuqui-embed')`, piso Node ≥20.19 / ≥22.12), más las dos alternativas probadas para Nodes más viejos (ruta relativa a `node_modules`, o `await import()` con la config `async`).
- Fuera de alcance declarado: **un embed por `project`** dentro de un sitio multi-doc. Hoy el widget es del sitio, uno por deploy; el caso por sección es una v2.

## v0.3.0 — 2026-08-25

Nace la faceta `paises`. **No es un eje**: no multiplica el build, no bifurca
URLs y `TIPOS_DE_EJE` no se toca. Es un campo que viaja al índice y se filtra
duro, como `modules` — con una diferencia que es todo el diseño: el tag
**excluye**, y la **ausencia del tag nunca oculta**.

- indice: `politicaDeEje()` suma `paises` a `filtrosDominio` y `camposDominio` cuando el índice declara `build.metadata.paises` con vocabulario. Sin vocabulario no hay faceta: ni filtro, ni campo, ni comodín.
- indice: `pasaFiltros()` gana el **comodín por faceta** (`politica.dominiosComodin`): en un dominio con comodín, la lista propia vacía o ausente **pasa siempre**. Es el Fix #12 una faceta más abajo — sin esto, filtrar por UY borra todo el contenido universal, que es la mayor parte del manual. `modules` conserva la semántica opuesta: sin módulos declarados, no matchea ningún filtro de módulo.
- indice: `paises` viaja en el hit de `buscar()` y en la salida de `leer()`, con `null` —no `[]`— cuando el artículo es universal: un array vacío se lee como "ningún país" y es justo lo contrario.
- mcp-handler: `buscar()` expone el filtro `paises` cuando **el índice** declara el vocabulario (mismo criterio que el eje: el config declara prosa, el índice declara qué hay). El prompt dice las tres cosas que el LLM no puede deducir del nombre del parámetro: el filtro es duro, excluye, y un artículo sin país se devuelve siempre.
- config: `metadata.paises` entra al schema del `docs.config.json` — vocabulario cerrado, ISO alpha-2 en MAYÚSCULAS.
- docusaurus-theme: badge de país arriba del h1 (`DocItem/Content.js`, wrapper de `@theme-init/DocItem/Content`) — "Solo Argentina" / "Solo Chile y Uruguay", con los nombres de un mapa AR/CL/UY y no el código pelado. Una página sin `paises:` **no** lleva badge.
- docusaurus-theme: indicador discreto en el árbol para las clases `pais-AR` / `pais-CL` / `pais-UY` que el build del consumidor estampa vía `sidebar_class_name`. Los dos estilos van en `styles.css`, con su variante de modo oscuro.

## v0.2.0 — 2026-08-25

- docusaurus-theme: nace la capa de theme del paquete — `lib/docusaurus-plugin.cjs` + `lib/docusaurus-theme/`. El consumidor agrega `require.resolve('@ingadhoc/docs-platform/docusaurus-plugin')` a sus `plugins:` y obtiene el scope MDX y los estilos, sin swizzle.
- docusaurus-theme: componente `<Video url title/>` global en MDX — YouTube embebido con miniatura derivada del ID y sin iframe hasta el click (patrón lite-youtube); cualquier otra URL rinde un botón "Ver video". Laudo del 24/08 (estándar § Videos y gifs).
- docusaurus-theme: los títulos del contenido suben un escalón — h2 2.25rem, h3 1.7rem, h4 1.15rem (el h1 ya estaba en 3rem y no se toca). Pedido de los POs del 24/08.
- video-url: parseo puro exportado (`parsearUrlVideo`, `idDeYoutube`) en `@ingadhoc/docs-platform/video-url`, con sus 14 casos de test.

## v0.1.2 — 2026-08-24

- guard/tests: la suite `bloques` le declara al guard su árbol de fixtures (`--contenido=`) — el chequeo de procedencia de v0.1.1 la detectaba, correctamente, como manifiesto ajeno.

## v0.1.1 — 2026-08-24

Tres fixes del guard de fuga, **medidos contra el deploy público de Finanzas**
(`oba-docs`, commit `37269f7`). Ese build quedó rojo con 5 "fugas" y ninguna era
una fuga: cada falso positivo destapó un problema distinto del guard. Los tres
quedaron fuera del snapshot con el que se unificó la plataforma y entran acá.

Un falso positivo del guard no es gratis: se paga reescribiendo prosa correcta
o —peor— aprendiendo a ignorar el guard, que es exactamente la forma en que un
gate de seguridad deja de proteger.

- [seguridad] guard: los límites de BLOQUE cortan el n-grama y los INLINE no.
  `normalizar()` reemplazaba TODO tag por un espacio, así que el final de un
  bloque quedaba pegado al principio del siguiente y nacían trigramas que nadie
  escribió (`<h2>Qué agrega el módulo</h2><p>En la sección…` → "el módulo en";
  dos entradas del search-index → "a cobrar pago"). Eran 4 de los 5 falsos
  positivos. Ahora los tags de bloque pasan a `\n` y el escaneo va segmento por
  segmento, para que ningún match cruce dos bloques. Los inline siguen siendo un
  espacio: `<strong>timeout</strong> del webservice` tiene que seguir matcheando
  o el guard queda ciego justo donde una frase interna lleva una negrita adentro.
- [seguridad] guard: los escapes `\n\r\t…` del fallback de JSON roto se decodifican
  a `\n`, no a espacio. Mismo principio: eran un salto de línea en el fuente, y
  las palabras de un lado y del otro nunca fueron contiguas.
- [seguridad] guard: el manifiesto tiene que ser **del contenido que se publica**.
  Si `.guard/removido.json` declara un árbol (`contenido`, o `content` en el
  emisor viejo) distinto del que se está escaneando, el guard falla. Esto es lo
  que explica por qué la verificación local de Finanzas daba 0 hits y Vercel
  encontraba 5: la suite de bloques corre el preprocesador contra un fixture y
  deja SU manifiesto ahí —20 sondas en vez de 853—, y el guard corrido después
  medía el sitio real contra las sondas de un fixture, saliendo verde POR VACÍO.
  Un manifiesto que no declara el árbol no se rechaza: el chequeo entra a medida
  que los repos emiten el campo. El nombre esperado se pasa con `--contenido=`
  (default `content`).

Lo que NO viaja en este bump: las sondas que discriminan (descartar trigramas de
puras palabras funcionales o números, como `la 19 0`, y fallar si una línea
interna se queda sin sonda). Es del emisor —el preprocesador de cada repo—, no
del guard, y sigue en cada repo hasta que el preprocesador se unifique.

## v0.1.0 — 2026-08-23

Primer paquete. Unifica en un solo lugar el motor de búsqueda, el núcleo del
MCP, el gate del edge y el guard de fuga que vivían forkeados en `oba-docs`,
`odumbo-docs` y `adhoc-docs` (ADR 0006 y 0007 de `knowledge-management`,
Etapa A de la spec `arquitectura-plataforma-docs`). No es un merge: cada
diferencia se clasificó como fix, dialecto del eje, dominio del corpus o ruido,
y **los fixes se conservan todos**. La evidencia, archivo por archivo y con
`archivo:línea`, está en `docs/unificacion/`.

### El contrato, que antes no existía

- config: `docs.config.json` tiene schema publicado (`schema/docs.config.schema.json`),
  `schemaVersion` y validador propio sin dependencias (`lib/config.mjs`). Antes
  eran tres esquemas distintos y ningún validador: "ahí empezó el fork".
- config: el eje del corpus es UN objeto (`{ tipo: version|project|none,
  default?, valores[] }`) y reemplaza a `versions`/`latest`/`versionado`/
  `projects`/`versionLabel`/`versionPath`. `versionedSections` se borra (era
  código muerto: cero lecturas en los tres repos).
- config: `deploy.guardDeFuga` es obligatorio — la ausencia del guard de fuga
  deja de poder ser silenciosa (se declara con `motivo`).
- índice: `schemaVersion`, `build.audiencia` (una sola clave, en castellano),
  `build.eje`, `build.metadata`, `build.conCuerpo`, `articulos[].eje` y
  `articulos[].id` emitido por el build (`${eje ?? '*'}::${slug}`).
- los dos lectores TIRAN si el emisor declara un `schemaVersion` más nuevo del
  que saben leer, y si no lo declara. Nada de degradar en silencio.

### Del motor de búsqueda — rescatado de `oba-docs` (los fixes que nunca se propagaron)

- indice: STOPWORDS del español + `processTerm` compartido entre indexado y
  query (fix #11). Sin esto, "quiero saber cómo hago para dar por pagada una
  factura" devolvía cero: cada palabra de relleno era un filtro más.
- indice: fallback automático a OR cuando el AND da 0, con `modo:
  "or-fallback"` y una `nota` que le pide al agente verificar pertinencia antes
  de citar (fix #12). Los filtros por metadata siguen exactos y duros en los
  dos modos.
- indice: los artículos fuera del eje (`eje: null`, el cross-version de
  `relacion/`) pasan cualquier filtro del eje y `leer()` los devuelve para
  cualquier valor pedido. Sin esto, TODO el contenido cross-version era
  invisible en la práctica: la skill del consumidor filtra siempre por versión.
- indice: hint de "tu query es toda palabras vacías", y el texto del hint de
  filtros consciente del fallback OR.
- mcp-handler: la prosa de `buscar()` que describe el or-fallback y los
  artículos cross-eje. Estaba sólo en `oba-docs` y era la mejor descripción de
  tool de las tres — al unificar se perdía.

### Del motor de búsqueda — rescatado de `adhoc-docs`

- indice: `motivo` machine-readable en los soft-fail de `leer()`
  (`slug-inexistente`, `slug-fuera-del-valor-pedido`, `ambiguo-en-eje`): el
  agente ramifica sin parsear castellano.
- indice: URLs absolutas también en las sugerencias de los soft-fail (antes la
  mitad de las URLs de una misma respuesta eran pegables en un ticket y la otra
  mitad no).
- indice: `leer()` devuelve ambigüedad estructurada en vez de elegir cuando el
  corpus no declara `eje.default`; `buscar()` sin filtro del eje avisa que los
  resultados vienen mezclados de varios valores — ahora para los dos ejes, no
  sólo para `project`.
- indice: el label del valor del eje viaja a la respuesta, y `mapa()` expone los
  valores DECLARADOS además de los presentes (un valor declarado que no aparece
  no tiene docu o su fetch falló, y eso se ve).

### Del motor de búsqueda — rescatado de `odumbo-docs`

- indice / mcp-handler: el eje es configurable y **no se ofrece lo que no
  existe**: con `eje.tipo: "none"` el MCP no expone el filtro del eje, y sin
  `metadata.modules` no expone `modules`. Una tool que ofrece un filtro sin
  contenido detrás miente y manda al agente a reintentar contra una pared.
- indice: `mapa()` no emite listas vacías del eje: un `valores: []` con un
  `default: null` al lado invita al agente a preguntarse qué falta.

### Seguridad

- [seguridad] gate: fail-closed sobre la VARIABLE y no sólo sobre su valor.
  `DOCS_AUDIENCE` ausente o desconocida es 503 y corta todo — HTML, índice de
  búsqueda, assets y el MCP incluso con Bearer válido. En `oba-docs` la línea
  era `if (env.DOCS_AUDIENCE !== 'interno') return null` y el sitio quedaba
  público POR DESCARTE; las env vars de Vercel se hornean en el build, así que
  un deployment buildeado antes de que la variable existiera se quedaba sin
  gate para siempre (le pasó).
- [seguridad] gate: el default de `audiencias` es `['interno']`, el estricto.
  Un consumidor que se olvida de declarar la lista obtiene gate incondicional,
  no sitio abierto. Si el olvido cuesta algo, que cueste disponibilidad.
- [seguridad] gate: fail-closed también en la capa función (`mcp-handler`), no
  sólo en el edge: audiencia ausente o no servible es 503 para todo, incluido
  el GET informativo. Cubre el modo de falla de la función invocada sin pasar
  por el middleware.
- [seguridad] gate: el 503 no delata que detrás hay un sitio interno, no se
  indexa (`X-Robots-Tag`) y no se cachea.
- [seguridad] guard: el guard de fuga entra al paquete como bin
  (`docs-guard-fuga`) y por lo tanto entra a `adhoc-docs`, que no lo tenía.
- [seguridad] guard: la audiencia esperada sale de `VERCEL_PROJECT_ID` contra
  `deploy.proyectos`, no de `DOCS_AUDIENCE` — la versión vieja comparaba la env
  var contra un archivo escrito DESDE esa env var: una tautología que aprobaba
  el modo de falla que decía atacar.
- [seguridad] guard: cuatro refuerzos de estrictez — contrato ilegible o
  inválido falla con nombre (antes era un `TypeError`), `--esperada` se rechaza
  corriendo en Vercel (antes se ignoraba en silencio, y era el camino corto
  para neutralizar la fuente independiente desde el buildCommand), y el chequeo
  de `.guard/` dentro de la salida ya no depende de que haya sondas.
- [seguridad] guard: el índice del MCP (`api/_generated/index.json`) se escanea
  aunque viva fuera de la salida del sitio: es el artefacto con el cuerpo
  entero de cada artículo, el más caro de fugar.
- [seguridad] guard: falsos positivos que bloquearon deploys limpios, cerrados
  — sondas por trigramas (no palabras sueltas del bundle de React), tags HTML
  removidos antes de normalizar, JSON decodificado con `JSON.parse` y no con
  regex sobre los escapes, y límites de palabra con lookaround en vez de `\b`
  (que es ASCII y se rompe con acentos).
- auth: `igual()` documenta lo que hace de verdad. El comentario de `oba-docs`
  ("hasheamos primero, dos digests de 32 bytes") describía un código que no
  existe — un comentario que miente sobre una comparación en tiempo constante
  es una trampa para el próximo que la toque.
- tokens: la gramática de `DOCS_MCP_TOKENS` vive una sola vez, compartida entre
  el edge (que compara con su `equal()` propio) y la función (que usa
  `node:crypto`). Dos parsers del mismo formato divergen, y cuando divergen el
  gate y el `withMcpAuth` dejan de estar de acuerdo sobre qué token vale.

### Herramientas nuevas del paquete

- `docs-guard-fuga`: el guard, como bin, con paths por argumento.
- `docs-drift-check`: mide el rezago del pin de un consumidor contra el último
  tag, falla si hay `[seguridad]` de guard o gate sin adoptar, y siempre
  reporta el lag en días (el insumo de la alarma de la Etapa B). Sin red, exit
  0 con warning: GitHub caído no puede volverse un build caído.
- suites del paquete: `buscar`, `mcp`, `middleware`, `guard`, `config` y
  `bloques` (esta última necesita un repo de contenido y se skipea con motivo
  si no hay).

### Cambios de comportamiento observables para los consumidores

- el GET informativo del MCP devuelve **503** si el deployment no declara una
  audiencia servible (antes devolvía el cartel).
- `leer()` sin valor del eje ya no cae a `candidatos[0]`: o elige el `default`
  declarado **y lo dice** (`elegidoPor: "default"`), o devuelve ambigüedad.
- `otrasVersiones` / `mismoSlugEnOtrosProjects` → **`otrosDelEje`**
  (`[{ valor, url }]`).
- `mapa()` devuelve el eje como objeto (`eje: { tipo, param, valores, default?,
  declarados? }`) y ya no `versionado` / `latest` / `versiones` / `projects`.
- los builds tienen que emitir `schemaVersion`, `build.audiencia`, `build.eje`,
  `build.conCuerpo` y `articulos[].id`; los índices viejos no se leen.
