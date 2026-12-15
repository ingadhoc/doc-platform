/**
 * El motor de búsqueda sobre el índice del corpus. VERSIÓN UNIFICADA
 * (best-of-three de oba-docs / odumbo-docs / adhoc-docs).
 *
 * NO SABE DE DÓNDE SALE EL ÍNDICE. Recibe el JSON ya leído (`crearMotor`) y no
 * importa nada de node ni lee el entorno, así que corre igual en la función
 * del MCP y en el navegador. La carga desde disco del MCP vive en
 * `indice.mjs`. Un solo motor para los dos llamadores es el punto: si el sitio
 * tuviera su copia, el agente y la persona rankearían distinto sobre el mismo
 * corpus y nadie lo vería hasta comparar a mano.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * EL EJE ES UN OBJETO DEL CONTRATO, NO UN DIALECTO
 *
 * Los tres repos de origen tenían el mismo motor con tres ejes distintos:
 * `version` (oba), ninguno (odumbo, `versionado: false`) y `project`
 * (adhoc). Acá el eje entra por el índice como el MISMO objeto que declara
 * `docs.config.json` (`{ tipo, default?, valores[] }`, ver
 * `schema/docs.config.schema.json` y `docs/unificacion/diseno-eje.md`), y el
 * artículo lo materializa en UN campo genérico: `articulos[].eje`
 * (`null` = fuera del eje). La palabra del dominio —`version` / `project`—
 * vive sólo en la superficie que ve el LLM: el nombre del parámetro de las
 * tools, el campo del hit y los textos. Ver `VOCABULARIO`.
 *
 * LA REGLA DEL LECTOR (contrato-indice.md §4): el índice declara
 * `schemaVersion` y este módulo TIRA si falta o si el emisor es más nuevo de
 * lo que sabe leer. No hay degradación blanda: un índice equivocado que
 * responde mal es peor que uno que no responde.
 */

import MiniSearch from 'minisearch';

/**
 * Versión del contrato índice ↔ motor que este módulo sabe leer. La 2 es la 1
 * más `build.idiomas` (ver `politicaDeIdioma`): un índice sin idiomas sigue
 * saliendo en 1, y uno con idiomas sale en 2 para que un motor viejo lo RECHACE
 * en vez de indexar los dos idiomas mezclados con el analizador del castellano.
 */
export const INDICE_SOPORTADO = 2;

/**
 * LOS DOS LLAMADORES DEL MOTOR, Y POR QUÉ NO COMPARTEN CONFIGURACIÓN.
 *
 * Este motor lo consulta un agente por MCP y —desde la task 75112— también una
 * persona en el buscador del sitio. Miden distinto, y está medido: lo que a uno
 * le sirve al otro le estorba.
 *
 *   - RESCATE DE TIPEO. El fuzzy estuvo apagado con este razonamiento (spec,
 *     review 19/08): "quien escribe la query es un LLM, que reformula limpio y
 *     reintenta gratis; sobre español el fuzzy mete falsos positivos. Queda
 *     tras este flag hasta que un caso real lo pida". Las dos mitades son
 *     ciertas. Una persona en el navbar NO reformula: escribe una vez, mira, y
 *     si no hay nada se va. Medido contra el índice publicado de oba-docs:
 *     `persepciones` devolvía CERO, y el buscador viejo del sitio la resolvía.
 *     Prendido globalmente rompe tres casos del golden set (`costo de merc`
 *     3º→4º, `facturación electrónica` 4º→6º con y sin tilde); como ÚLTIMO
 *     RECURSO no toca ninguno y rescata 7 de 7 tipeos probados, y los
 *     disparates (`asdfgh`) siguen dando cero.
 *   - RELLENO OR. Cuando el AND da cero, el motor afloja a OR y devuelve lo que
 *     matchea ALGUNOS términos, con una `nota` que pide verificar pertinencia.
 *     Para el agente es correcto y ahorra un viaje (fix #12). Para una persona
 *     es lo contrario: medido, `impresora fiscal epson` devuelve 124 resultados
 *     y `l10n_ar_afipws timeout` 391, y ninguna de las dos existe en el corpus.
 *     391 resultados sobre algo que no documentamos es PEOR que "no
 *     encontramos nada", porque los primeros parecen respuestas.
 *   - NOTA DE POBREZA. Cuando queda UN solo candidato el motor lo dice en una
 *     `nota`. Es prosa escrita para un lector que la lee y puede actuar: le
 *     pide verificar pertinencia y no concluir "no está documentado" sin antes
 *     aflojar el filtro. Una persona no lee eso —y no debería: para ella la
 *     honestidad es la interfaz, no un párrafo—, así que su perfil la apaga.
 *     Es la razón por la que esto es una capacidad del perfil y no un `if`
 *     sobre el modo: el caso es alcanzable por los dos llamadores.
 *
 * SE DECLARA, NO SE DETECTA. El perfil es un parámetro de `buscar()`, no algo
 * que el motor adivine por un header o un user-agent: eso es frágil en los dos
 * sentidos y deja el comportamiento colgado de algo que el llamador no declara.
 *
 * Y LO ATA QUIEN INYECTA EL MOTOR, no quien escribe la query. `crearMcp()`
 * recibe el módulo del índice inyectado, así que el handler del agente nunca
 * expone el perfil en el schema de su tool — si fuera un campo más de la tool,
 * el LLM podría ponerlo mal. El sitio pasa `PERFIL.persona` desde su propio
 * llamador.
 *
 * El default es `agente`: así todo lo que ya existía sigue igual sin tocar una
 * línea, y el que se tiene que declarar es el caso nuevo.
 */
// `resaltado`: each hit carries the index terms it matched, so the site
// highlights exactly what the engine found (see `ubicarTerminos`).
export const PERFIL = {
  agente: { rescateDeTipeo: false, rellenoOr: true, notaDePobreza: true, resaltado: false, andRelajado: true },
  persona: { rescateDeTipeo: true, rellenoOr: false, notaDePobreza: false, resaltado: true, andRelajado: true },
};

/** Tope de hits por página de `buscar()`. Era 20 hasta v0.20.0: la mitad
 *  de la respuesta, y el acierto vive en el top 3 (medido con el banco). */
export const PAGINA_BUSCAR = 10;

/** Tope de headings por hit de `buscar()`: los del primer nivel bajo el
 *  título, en orden. El árbol completo lo da `leer()`. */
export const HEADINGS_POR_HIT = 8;

/** Tope de artículos por página de `mapa({ seccion })`. */
export const PAGINA_MAPA = 50;

/** Umbral de paginado del body. El límite real de Vercel es 4,5 MB por
 *  respuesta; con 200K caracteres por página quedamos un orden de magnitud
 *  abajo aun contando el escape de JSON. En la práctica no debería activarse. */
export const PAGINA_LEER = 200_000;

// ───────────────────────────────────────────────────────────── el eje

/** Los tres tipos de eje del contrato. */
export const TIPOS_DE_EJE = ['version', 'project', 'none'];

/**
 * Traduce el objeto `eje` del contrato al descriptor que consume el resto del
 * módulo. Es la única función que sabe qué implica cada `tipo`.
 *
 * Entra: `build.eje = { tipo, default?, valores? }` — el mismo objeto de
 * `docs.config.json`, emitido por el build (contrato-indice.md §3.3).
 *
 * Campos del descriptor:
 *   · `tipo`     `version` | `project` | `none`.
 *   · `hay`      hay eje (todo menos `none`).
 *   · `campo`    propiedad del artículo que lo materializa: `eje`, o `null`
 *                si el corpus no tiene eje. Genérica a propósito: es UN campo
 *                y no `version`/`project`, así que `pasaFiltros`, `hitDe`,
 *                `leer()` y los hints son UN código y no tres.
 *   · `param`    la palabra del DOMINIO: el nombre del parámetro en las tools
 *                y del campo en las respuestas (`version` / `project`).
 *   · `default`  el valor que gana cuando nadie lo pide. Su PRESENCIA es la
 *                política de desambiguación de `leer()` (diseno-eje.md §3).
 *   · `comodin`  un artículo con el campo en `null` aplica a TODOS los
 *                valores del eje (el caso cross-version de oba). Con eje
 *                `project` es `false`: un doc sin project no es "de todos".
 *   · `orden`    cómo se ordena la lista de valores (desc para versiones,
 *                alfabético para projects: entre projects no hay "el nuevo").
 *   · `sinValor` qué hace `leer()` sin valor del eje pedido: `default` (hay
 *                a quién elegir, y se ANUNCIA) o `ambiguo` (no lo hay: se
 *                devuelve la ambigüedad en vez de elegir por orden de
 *                inserción del índice).
 *   · `avisoMezcla`  `buscar()` sin filtro que trae varios valores del eje
 *                avisa que están mezclados, para que el agente atribuya antes
 *                de redactar. Encendido para los dos ejes (diseno-eje.md §3:
 *                mezclar la 18 con la 19 sin atribuir es tan caro como
 *                mezclar `oba` con `odumbo`).
 *   · `hintAgrupaPorEje` los hints agrupan por `eje/seccion` en vez de por
 *                `seccion` sola (tiene sentido cuando el eje es la unidad de
 *                atribución: projects).
 *   · `filtrosDominio` / `camposDominio` facetas de dominio del corpus, que
 *                salen de `build.metadata` (`modules` en OBA/Odumbo, `type`
 *                en adhoc-docs, `paises` en OBA). No son ejes: un artículo
 *                pertenece a UN valor del eje y a N valores de una faceta.
 *   · `dominiosComodin` las facetas cuya AUSENCIA significa "todos" en vez de
 *                "ninguno" (ver `pasaFiltros`). `paises` es la única hoy;
 *                `modules` NO: un artículo que no declara módulos no es "de
 *                todos los módulos".
 *
 * `paises` NO es un eje y por eso no entra en `TIPOS_DE_EJE`: no multiplica el
 * build ni bifurca URLs (frontmatter.md § "Países: una faceta, no un eje"). Es
 * un campo que viaja al índice y se filtra duro, como `modules`.
 */
export function politicaDeEje(build) {
  const declarado = build?.eje;
  if (!declarado || typeof declarado !== 'object' || Array.isArray(declarado)) {
    throw new Error(
      'el índice no declara `build.eje` como objeto { tipo, default?, valores? }: ' +
        'lo emitió un build pre-unificación (el `versionado`/`projects`/`latest` de los tres ' +
        'dialectos ya no se lee). Corré el build del paquete actual.',
    );
  }
  if (!TIPOS_DE_EJE.includes(declarado.tipo)) {
    throw new Error(
      `\`build.eje.tipo\` = ${JSON.stringify(declarado.tipo)} no es un tipo de eje: ` +
        `esperaba ${TIPOS_DE_EJE.join(' | ')}.`,
    );
  }

  const tipo = declarado.tipo;
  const hay = tipo !== 'none';
  const metadata = build?.metadata ?? {};
  const conModules = metadata.modules === true;
  const conTypes = Array.isArray(metadata.types) && metadata.types.length > 0;
  // El vocabulario de países lo declara el corpus (`metadata.paises`). Lista
  // vacía o ausente = el corpus no tiene la faceta y el MCP no ofrece el
  // filtro: una tool que ofrece un filtro sin contenido detrás miente.
  const conPaises = Array.isArray(metadata.paises) && metadata.paises.length > 0;
  /**
   * Los doc sets: varias documentaciones conviviendo en el mismo corpus (ej.
   * «Manual de usuario» y «Novedades de versión»).
   *
   * Lo declara el ÍNDICE (`build.metadata.docSets`), no el config del repo, por
   * lo mismo que `paises`: una declaración no se entera de que el contenido se
   * movió. Lista vacía o ausente = el corpus no tiene doc sets y la tool no
   * ofrece el filtro.
   *
   * ES ORTOGONAL AL EJE, no un segundo eje. `diseno-eje.md` §7 anticipó que el
   * día que hiciera falta `project × version` la salida sería un
   * `schemaVersion: 2` con `ejes` plural — esto NO es ese caso y no conviene
   * leerlo así: un doc set no discrimina el mismo contenido por otra dimensión,
   * agrupa secciones distintas. Cada doc set se sirve en TODOS los valores del
   * eje, y el eje sigue siendo uno solo por corpus.
   *
   * SIN COMODÍN, a diferencia de `paises`: todo artículo pertenece a exactamente
   * un doc set, así que la ausencia del campo no significa «todos» — significa
   * que el build no lo emitió. La asimetría es la trampa de este módulo y acá se
   * resuelve del lado de `modules`, no del de `paises`.
   */
  const conDocSets = Array.isArray(metadata.docSets) && metadata.docSets.length > 0;

  return {
    tipo,
    hay,
    campo: hay ? 'eje' : null,
    param: hay ? tipo : null,
    default: hay ? (declarado.default ?? null) : null,
    valoresDeclarados: Array.isArray(declarado.valores) ? declarado.valores : [],
    comodin: tipo === 'version',
    orden: tipo === 'version' ? 'desc' : 'asc',
    sinValor: hay && declarado.default != null ? 'default' : 'ambiguo',
    avisoMezcla: hay,
    hintAgrupaPorEje: tipo === 'project',
    filtrosDominio: [
      ...(conModules ? ['modules'] : []),
      ...(conPaises ? ['paises'] : []),
      ...(conDocSets ? ['docSet'] : []),
    ],
    camposDominio: [
      ...(conModules ? ['modules'] : []),
      ...(conPaises ? ['paises'] : []),
      ...(conTypes ? ['type'] : []),
      ...(conDocSets ? ['docSet'] : []),
    ],
    dominiosComodin: new Set(conPaises ? ['paises'] : []),
    paisesDeclarados: conPaises ? metadata.paises.map(String) : [],
    // El país de la mayoría de los lectores del sitio. Sin él, `buscar()` no
    // reordena por país (ver `preferirPais`).
    paisPorDefecto: conPaises && metadata.paises.map(String).includes(String(metadata.paisPorDefecto))
      ? String(metadata.paisPorDefecto)
      : null,
    // `avisoMezclaDocSet` es hermano de `avisoMezcla` y existe por el mismo
    // motivo: mezclar en una respuesta el manual con las novedades de versión
    // sin atribuir es el error caro de este corpus — el agente cita una nota de
    // cambio como si fuera el procedimiento vigente.
    docSetsDeclarados: conDocSets
      ? metadata.docSets.map((d) => (typeof d === 'string' ? { id: d, label: d } : { id: String(d.id), label: String(d.label ?? d.id) }))
      : [],
    avisoMezclaDocSet: conDocSets,
  };
}

/**
 * Los nombres y los textos que hablan el idioma del dominio. El índice y el
 * config hablan genérico (`eje`); las tools y las respuestas que lee el LLM
 * hablan `version` o `project` (diseno-eje.md §4): el nombre del parámetro es
 * prompt, y "otra versión de lo mismo" no es lo mismo que "otro documento que
 * comparte nombre de archivo".
 *
 * Lo que SÍ se unificó de nombre (diseno-eje.md §3): `otrosDelEje` (era
 * `otrasVersiones` / `mismoSlugEnOtrosProjects`) y los `motivo` de los
 * soft-fail (`slug-fuera-del-valor-pedido`, `ambiguo-en-eje`), que son
 * machine-readable y no tienen por qué diferir por corpus.
 */
const VOCABULARIO = {
  version: {
    pedido: 'versionPedida',
    disponibles: 'versionesDisponibles',
    hintAflojar: (valores, cuantos, deDonde) =>
      `Sacando el filtro \`version\` (${valores.join(', ')}) hay ${cuantos} resultado(s), ` +
      `de: ${deDonde.join(', ')}. ` +
      'Ojo: eso devuelve otras versiones de Odoo — decilo explícitamente si las citás.',
    sinValor: (pedidos, disponibles) =>
      `No hay documentación para la versión ${pedidos.join(', ')} de Odoo: solo para ` +
      `${disponibles.join(', ')}. No contestes con otra versión como si fuera la del usuario: ` +
      'decile que su versión no está documentada. Si igual le sirve la más cercana, citala ' +
      'aclarando de qué versión es.',
    noCoincide: (slug, valor) =>
      `El slug "${slug}" existe, pero no para la versión ${valor}. ` +
      'La versión pedida manda: no te devuelvo otra sin que la pidas.',
    ambiguo: (slug, cuantos, valores) =>
      `El slug "${slug}" existe en ${cuantos} versiones (${valores.join(', ')}) y no me dijiste ` +
      'cuál. No elijo por mi cuenta: el corpus no declara una versión por default ' +
      '(`eje.default` en docs.config.json), y devolverte la equivocada te haría citar ' +
      'documentación de otra versión de Odoo. Repetí el `leer()` con la `version` que corresponda.',
    elegido: (valor) =>
      `No pediste versión: te devuelvo la ${valor}, que es la declarada por default en el corpus. ` +
      'Las otras están en `otrosDelEje` — si el usuario preguntó por otra, repetí el `leer()`.',
    mezcla: (valores) =>
      `Los resultados vienen de ${valores.length} versiones distintas (${valores.join(', ')}). ` +
      'Cada hit trae su `version`: citá siempre de cuál es, o volvé a buscar con el filtro ' +
      '`version` puesto si ya sabés sobre cuál te preguntaron.',
  },
  project: {
    pedido: 'projectPedido',
    disponibles: 'projectsDisponibles',
    // El aviso que con eje versión es "ojo, eso devuelve otras versiones de
    // Odoo". Acá el riesgo no es citar una versión vieja: es citar la
    // documentación de OTRO project como si fuera del que preguntaron.
    // `oba` y `odumbo` describen temas parecidos con criterios propios, y un
    // párrafo de uno leído como del otro es una respuesta creíble y
    // equivocada. Por eso el hint NOMBRA los projects de donde salen los
    // resultados: el agente tiene que poder atribuir sin volver a buscar.
    hintAflojar: (valores, cuantos, deDonde) =>
      `Sacando el filtro \`project\` (${valores.join(', ')}) hay ${cuantos} ` +
      `resultado(s), pero son de otro(s) project(s): ${deDonde.join(', ')}. ` +
      'La documentación de projects distintos habla de temas parecidos con criterios ' +
      'propios, así que NO sirve como respuesta sobre ' +
      `${valores.join(', ')}: si la citás, decí de qué project es y aclará que ` +
      'no es la del que te preguntaron.',
    sinValor: (pedidos, disponibles) =>
      `No hay ningún project ${pedidos.map((p) => `"${p}"`).join(', ')} en este corpus: los que ` +
      `hay son ${disponibles.join(', ')}. Repetí con uno de esos, o sin \`project\`.`,
    noCoincide: (slug, valor) =>
      `El slug "${slug}" existe, pero no en el project "${valor}". ` +
      'El project pedido manda: no te devuelvo el artículo de otro sin que lo pidas, ' +
      'porque la documentación de dos projects distintos no es intercambiable.',
    ambiguo: (slug, cuantos, valores) =>
      `El slug "${slug}" existe en ${cuantos} projects (${valores.join(', ')}) y no me dijiste ` +
      'cuál. No elijo por mi cuenta: entre projects no hay uno "por default", y devolverte el ' +
      'equivocado te haría citar la documentación de otro producto. Repetí el `leer()` ' +
      'con el `project` que corresponda.',
    elegido: (valor) =>
      `No pediste project: te devuelvo "${valor}", que es el declarado por default en el corpus.`,
    mezcla: (valores) =>
      `Los resultados vienen de ${valores.length} projects distintos (${valores.join(', ')}). ` +
      'Cada hit trae su `project`: citá siempre de cuál es, o volvé a buscar con el filtro ' +
      '`project` puesto si ya sabés sobre cuál te preguntaron.',
  },
};

/**
 * El eje que expone `mapa()`: el MISMO objeto del contrato, más los valores
 * presentes en el índice y los declarados por la config. Un valor declarado
 * que no aparece no tiene docu o su fetch falló — y eso se ve acá (fix de
 * observabilidad de adhoc-docs).
 *
 * Con `tipo: 'none'` no viaja nada más: un `valores: []` con un `default: null`
 * al lado invita al agente a preguntarse cuál falta (criterio de odumbo-docs).
 */
function ejeEnMapa(idx) {
  const p = idx.eje;
  if (!p.hay) return { eje: { tipo: 'none' } };
  const eje = { tipo: p.tipo, param: p.param, valores: idx.valoresDeEje };
  if (p.default != null) eje.default = p.default;
  if (idx.ejeDeclarado.length) eje.declarados = idx.ejeDeclarado;
  return { eje };
}

// ─────────────────────────────────────────────────── normalización y términos

/**
 * Normalización compartida entre la construcción del índice y la query.
 * MiniSearch no trae nada de español de fábrica: esto, las STOPWORDS de abajo y
 * el reductor de plurales es todo lo que hay, y build y runtime tienen que usar
 * exactamente la misma función (stemming no hay, y a propósito: ver
 * `reducirPlural`).
 *
 * Minúsculas + sin tildes (NFD y fuera los diacríticos), para que
 * "posicion fiscal" matchee "posición fiscal".
 */
export function normalizarTermino(termino) {
  return termino
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(COMPUESTO, '$1');
}

/** The `e-` prefix (`e-ticket`, `e-factura`) is part of the word: `eticket`. */
const COMPUESTO = /^(e)-(?=\p{L})/u;

/**
 * Stopwords del español, corta y conservadora. (Fix #11 de oba-docs.)
 *
 * POR QUÉ: la query no siempre la escribe alguien que tipea keywords — la
 * escribe un LLM que a veces pega la frase literal del cliente ("quiero
 * suscribirme al enterprise"). `buscar()` combina los términos con AND, así
 * que cada palabra de relleno es un filtro más que el artículo tiene que
 * cumplir; encima, con `prefix: true`, "de"/"la" matchean medio corpus sin
 * aportar señal. Sacar el relleno es lo que hace que la frase conversacional
 * recupere la página correcta.
 *
 * Va escrita SIN tildes a propósito: se compara contra el término YA
 * normalizado por `normalizarTermino`.
 *
 * CRITERIO DE INCLUSIÓN: solo palabras de función (artículos, preposiciones,
 * pronombres, demostrativos, interrogativos) y los verbos de encuadre de una
 * frase conversacional ("quiero", "necesito", "puedo", "hago"). Ante la duda
 * NO entra: una palabra que también es término del dominio pierde precisión
 * si la borramos. Quedaron AFUERA a propósito "no" y "sin" (aparecen con
 * sentido en las `keywords:` del corpus — "no sale el cae", "probar sin
 * romper") y "sobre".
 *
 * La MISMA función se aplica al indexar y al buscar: va en el `processTerm`
 * del constructor de MiniSearch, que es también el que usa `search()` salvo
 * que se pise en `searchOptions` (no lo pisamos).
 */
export const STOPWORDS = new Set([
  // artículos y determinantes
  'el', 'la', 'los', 'las', 'lo', 'un', 'una', 'unos', 'unas', 'al', 'del',
  // preposiciones y conjunciones
  'a', 'con', 'de', 'desde', 'en', 'entre', 'hasta', 'para', 'por', 'segun',
  'y', 'o', 'que',
  // pronombres y posesivos
  'me', 'mi', 'mis', 'te', 'tu', 'tus', 'se', 'su', 'sus', 'le', 'les', 'nos',
  // demostrativos
  'este', 'esta', 'esto', 'estos', 'estas', 'ese', 'esa', 'eso',
  // interrogativos y relativos
  'como', 'cuando', 'donde', 'cual', 'cuales', 'quien',
  // verbos de encuadre de la frase conversacional
  'quiero', 'queria', 'quisiera', 'necesito', 'puedo', 'podria', 'hago', 'hace',
  'hacer', 'tengo', 'hay', 'saber', 'es', 'son', 'ser',
]);

/**
 * Sufijos de plural en "-es" que SÍ se recortan: las terminaciones donde el
 * singular castellano es inequívocamente consonante (-ón, -al, -or, -ad, -én,
 * -el/-il/-ol/-ul). El resto de los "-es" NO entra a propósito: "-tes", "-mes",
 * "-bres", "-des", "-lles", "-bles" son plurales de palabras que terminan en
 * "-e" ("cliente", "informe", "nombre", "tarde", "detalle", "variable"), y ahí
 * el recorte correcto es el de la "s" sola. La `l` doble queda afuera de
 * `[eiou]les` por eso mismo: "controles" es de "control", pero "detalles" es de
 * "detalle".
 */
const PLURAL_ES = /(?:ones|ales|ores|ades|enes|[eiou]les)$/;

/**
 * Reductor de plurales castellanos. NO es un stemmer y no queremos que lo sea:
 * un stemmer español completo también recorta derivación y conjugación, y ahí
 * empieza a fabricar fantasmas ("deseada" → "des" → "de"). Esto cubre UNA cosa,
 * la que hoy es una regresión frente al buscador del sitio: que `clientes` no
 * traiga «Facturas de cliente» y `cobros` no traiga «Registrar un cobro».
 *
 * POR QUÉ HACE FALTA si ya hay `prefix: true`. El prefijo cubre UN sentido: la
 * query `cliente` matchea el término indexado `clientes` porque el término
 * EMPIEZA con la query. Al revés no: `clientes` no matchea `cliente`, que es
 * más corto. Llevando las dos formas a la misma clave, los dos sentidos quedan
 * cubiertos con el mismo índice.
 *
 * El castellano forma el plural de dos maneras y el reductor tiene esas dos:
 *
 *   1. "+s" tras vocal átona (factura→facturas, cobro→cobros, cliente→clientes).
 *      Sacar la "s" final es MONÓTONO respecto del prefijo: recorta un solo
 *      carácter, así que nunca puede romper un match que el prefijo ya daba
 *      (medido sobre el vocabulario publicado: 0 pares perdidos).
 *   2. "+es" tras consonante (percepción→percepciones, total→totales). Acá hay
 *      que sacar DOS caracteres, y eso sí puede romper el prefijo cuando el
 *      singular termina en "-e" — de ahí la lista cerrada de `PLURAL_ES`.
 *
 * Los tres guards:
 *   · menos de 5 caracteres no se toca: recortar destruye el término ("mes",
 *     "pais", "tres", "res") y, peor, acorta la QUERY, que con `prefix: true`
 *     pasa a pescar medio corpus ("mes" → "me" → "mercado", "medios", "metodo").
 *   · "-is"/"-us" no son plurales: "analisis", "crisis", "status", "virus".
 *   · "-ss" tampoco, y es el inglés que hay en el corpus: "access", "discuss".
 *
 * Deliberadamente AFUERA: "-ces" → "-z" ("lápices"→"lápiz", "veces"→"vez").
 * Se midió y no cierra: el castellano tiene demasiados singulares en "-ce" y la
 * regla rompe `enlace`→«enlaces», `índice`→«índices», `balance`→«balances»,
 * `avance`→«avances» y `invoice`→«invoices», que hoy funcionan por prefijo. Lo
 * que compra (nadie busca "veces") no paga lo que rompe.
 *
 * EL COSTO QUE ESTO TIENE, sin taparlo: la consulta `sobres` pasa a reducirse a
 * `sobre`, que en este corpus NO es relleno —aparece en 8 títulos («Acciones
 * sobre contactos», «Consideraciones especiales sobre IVA») y en 9 `keywords:`
 * («IVA sobre intereses», «sobre de documentos»)—, así que quien busque el
 * sobre físico ahora también pesca esas páginas. Idem `antes` → `ante`.
 *
 * El arreglo limpio sería mandar `sobre` a STOPWORDS, y NO se hace: quedó
 * afuera de esa lista a propósito y hay un test que lo fija (`buscar.test.mjs`,
 * "las palabras del dominio que también parecen relleno NO se descartan"),
 * justamente porque en este corpus tiene sentido. Entre perder una consulta
 * marginal y romper la de un término que el corpus usa de verdad, se elige
 * perder la consulta. Si `sobres` apareciera en las consultas reales, la salida
 * es una excepción acá, no cambiar las STOPWORDS.
 */
export function reducirPlural(termino) {
  if (termino.length < 5) return termino;
  if (!termino.endsWith('s')) return termino;
  if (/(?:is|us|ss)$/.test(termino)) return termino;
  if (termino.length >= 7 && PLURAL_ES.test(termino)) return termino.slice(0, -2);
  return termino.slice(0, -1);
}

/**
 * El `processTerm` que comparten índice y query: normaliza, descarta relleno y
 * unifica el plural con el singular.
 * Devolver `null` le dice a MiniSearch que el término no existe — tanto al
 * indexar como al buscar.
 *
 * El orden importa. `reducirPlural` va DESPUÉS de `normalizarTermino` (que ya
 * sacó las tildes) porque es lo que hace que "percepciones" y "percepción"
 * lleguen a la misma clave: sin sacar la tilde primero habría que escribir las
 * reglas dos veces. Y va DESPUÉS de las STOPWORDS, que están escritas en su
 * forma de superficie: reducir antes convertiría "cuales" en "cuale", que ya no
 * está en la lista y entraría como término con señal.
 */
export function procesarTermino(termino) {
  const limpio = normalizarTermino(termino);
  if (!limpio.length) return null;
  if (STOPWORDS.has(limpio)) return null;
  return reducirPlural(limpio);
}

/**
 * Stopwords del inglés, con el mismo criterio que las del castellano: palabras
 * de función, auxiliares y los verbos de encuadre de una pregunta ("how do I",
 * "can I", "I want to"). Ante la duda NO entra: quedaron afuera `no`, `not` y
 * `without` (el mismo motivo que `no`/`sin`), `may` (el mes), `get` y `like`.
 *
 * Suma los restos de las contracciones (`s`, `t`, `ll`, `re`, `ve`, `d`, `m`):
 * el tokenizer parte en el apóstrofo, así que "Tuqui's" llega como `tuqui` + `s`,
 * y con `prefix: true` una `s` suelta matchea medio corpus.
 */
export const STOPWORDS_EN = new Set([
  // artículos y determinantes
  'the', 'a', 'an', 'this', 'that', 'these', 'those', 'some', 'any',
  // preposiciones y conjunciones
  'of', 'to', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'into', 'about', 'as',
  'and', 'or', 'but', 'if', 'than', 'then', 'so',
  // pronombres y posesivos
  'i', 'me', 'my', 'we', 'our', 'you', 'your', 'it', 'its', 'they', 'them', 'their',
  'he', 'she', 'his', 'her', 'us',
  // auxiliares
  'is', 'are', 'was', 'were', 'be', 'been', 'am', 'do', 'does', 'did', 'can', 'could',
  'would', 'should', 'will', 'have', 'has', 'had',
  // interrogativos
  'how', 'what', 'when', 'where', 'which', 'who', 'why',
  // verbos de encuadre de la frase conversacional
  'want', 'need', 'there',
  // restos de contracciones
  's', 't', 'd', 'll', 're', 've', 'm',
]);

/**
 * Reductor de plurales ingleses, tan mínimo como el castellano y por lo mismo:
 * no es un stemmer (no toca `-ing` ni `-ed`), sólo lleva el plural a la clave
 * del singular para que `invoices` encuentre «Invoice».
 *
 *   · menos de 5 caracteres, o sin `s` final: no se toca.
 *   · `-ss`, `-us`, `-is`: no son plurales ("process", "status", "analysis").
 *   · `-ies` → `-y` ("companies" → "company", "queries" → "query"). Rompe
 *     "cookies" → "cooky"; en el inglés de tuqui-docs hay 11 "companies" y 1 "cookies".
 *   · `-sses`, `-xes`, `-zzes`, `-ches`, `-shes` → sin `es` ("processes",
 *     "taxes", "searches"). El resto de los `-es` pierde sólo la `s`: "cases",
 *     "invoices", "purchases" son plurales de palabras que terminan en `-e`.
 */
export function reducirPluralEn(termino) {
  if (termino.length < 5) return termino;
  if (!termino.endsWith('s')) return termino;
  if (/(?:ss|us|is)$/.test(termino)) return termino;
  if (termino.length >= 6 && termino.endsWith('ies')) return `${termino.slice(0, -3)}y`;
  if (/(?:sses|xes|zzes|ches|shes)$/.test(termino)) return termino.slice(0, -2);
  return termino.slice(0, -1);
}

/** El `processTerm` del inglés: la misma normalización, otro relleno y otro plural. */
export function procesarTerminoEn(termino) {
  const limpio = normalizarTermino(termino);
  if (!limpio.length) return null;
  if (STOPWORDS_EN.has(limpio)) return null;
  return reducirPluralEn(limpio);
}

/**
 * El analizador de cada idioma. `processTerm` no ve el documento —MiniSearch lo
 * llama con el término y el campo—, así que el idioma no se puede decidir por
 * artículo adentro de UN índice: cada idioma tiene su propio MiniSearch (ver
 * `construir`). Un idioma que no está acá no se sirve con el analizador de otro:
 * el índice que lo declara no carga.
 */
export const ANALIZADORES = Object.freeze({ es: procesarTermino, en: procesarTerminoEn });

/** El `processTerm` de un idioma; `es` si no se dice, que es lo que había. */
export function analizadorDe(idioma = 'es') {
  const analizador = ANALIZADORES[idioma];
  if (!analizador) {
    throw new Error(
      `no hay analizador para el idioma ${JSON.stringify(idioma)}: esta plataforma sabe ` +
        `${Object.keys(ANALIZADORES).join(', ')}. Un idioma no se sirve con el analizador de otro.`,
    );
  }
  return analizador;
}

/** Los términos con señal de una query. Para diagnóstico y para los hints. */
export function terminosDe(q, idioma = 'es') {
  const procesar = analizadorDe(idioma);
  return String(q || '')
    .split(/\s+/)
    .map((t) => procesar(t))
    .filter(Boolean);
}

/**
 * Terminaciones que `raizDe` recorta. Las de `SUFIJOS_CON_S` se prueban antes
 * de sacar la "s" final porque la "s" es parte del sufijo ("facturamos",
 * "imputaciones"): sacarla primero dejaría "facturamo". Dentro de cada lista,
 * de la más larga a la más corta.
 */
const SUFIJOS_CON_S = ['aciones', 'iciones', 'ciones', 'adores', 'adoras', 'ieron', 'aron', 'amos', 'emos', 'imos', 'ados', 'adas', 'idos', 'idas'];
const SUFIJOS = ['amiento', 'imiento', 'acion', 'icion', 'cion', 'iendo', 'ando', 'aban', 'aste', 'iste', 'ado', 'ada', 'ido', 'ida', 'aba', 'ian', 'ar', 'er', 'ir', 'an', 'en', 'io', 'o', 'a', 'e', 'i'];

/** Largo mínimo de lo que queda después de recortar un sufijo. */
const LARGO_MINIMO_RAIZ = 4;

/**
 * Raíz liviana de un término YA normalizado (minúsculas, sin tildes): recorta
 * la conjugación y la derivación más comunes del castellano para que `anulo`,
 * `anular` y `anulación` lleguen a la misma clave, `anul`.
 *
 * NO REEMPLAZA a `reducirPlural` NI VA EN `processTerm`, y es la razón por la
 * que un stemmer no entró en v0.13.0: recortar así fabrica fantasmas
 * ("deseada" → "dese") y, puesto en el índice principal, esos fantasmas
 * compiten con las coincidencias exactas. Acá la raíz vive en un campo APARTE
 * (`raices`), de peso bajo y sin prefijo, que se consulta junto con el índice
 * normal: lo exacto sigue ganando y la raíz sólo suma lo que el exacto no
 * encontraba. Medido con el banco (`bench/`).
 *
 * Los guards: no toca términos de menos de 5 caracteres ni deja raíces de
 * menos de 4 ("mes", "pais", "iva" quedan iguales), y no saca la "s" de
 * "-is"/"-us"/"-ss" ("analisis", "status", "access"), como `reducirPlural`.
 */
export function raizDe(termino) {
  if (!termino || termino.length < 5) return termino;
  const recortar = (t, sufijos) => {
    for (const sufijo of sufijos) {
      if (t.endsWith(sufijo) && t.length - sufijo.length >= LARGO_MINIMO_RAIZ) return t.slice(0, -sufijo.length);
    }
    return null;
  };
  const conS = recortar(termino, SUFIJOS_CON_S);
  if (conS) return conS;
  const sinS = termino.endsWith('s') && !/(?:is|us|ss)$/.test(termino) ? termino.slice(0, -1) : termino;
  return recortar(sinS, SUFIJOS) ?? sinS;
}

/**
 * Lo que el ranking necesita de cada idioma además del `processTerm`: sus
 * palabras vacías, su raíz liviana y desde qué largo un término se busca por
 * prefijo (sin el campo, `LARGO_MINIMO_PREFIJO`).
 *
 * EL INGLÉS NO TIENE RAÍZ. `raizDe` es castellano: en inglés no toca la
 * flexión (`created`, `creating` quedan iguales) y recorta lo que no es sufijo
 * (`between` → `betwe`, `manager` → `manag`). Se midió una variante mínima inglesa (un sufijo de
 * `-ation`, `-ing`, `-ed`, `-er`, `-e`… con los mismos guards) contra no tener
 * raíces: sobre los casos en inglés de tuqui-docs no mueve ni un acierto, así
 * que no se paga el campo. El prefijo de 4 sí se mantiene: con 1 o 3 se pierde
 * un @1 y con 5 da lo mismo. Medido con el banco (`bench/`).
 */
const FLEXION = Object.freeze({
  es: { stopwords: STOPWORDS, raiz: raizDe },
  en: { stopwords: STOPWORDS_EN, raiz: null },
});

/**
 * El `processTerm` del campo `raices` de un idioma, al indexar y al buscar.
 * Descarta las palabras vacías del idioma y después pasa la raíz por su
 * analizador, que es lo que MiniSearch le vuelve a aplicar al texto del campo
 * cuando lo indexa: así la clave de la query y la del índice son la misma.
 * `null` si el idioma no tiene raíz (no hay campo `raices`).
 */
const raicesPorIdioma = new Map();
function raizIndexadaDe(idioma = 'es') {
  if (raicesPorIdioma.has(idioma)) return raicesPorIdioma.get(idioma);
  const flexion = FLEXION[idioma];
  const procesar = analizadorDe(idioma);
  const fn = flexion?.raiz
    ? (termino) => {
        const limpio = normalizarTermino(termino);
        if (!limpio.length || flexion.stopwords.has(limpio)) return null;
        return procesar(flexion.raiz(limpio));
      }
    : null;
  raicesPorIdioma.set(idioma, fn);
  return fn;
}

/**
 * La señal mínima para detectar un idioma: el que gana tiene que juntar al
 * menos esto y sacarle esto de ventaja al segundo. Una palabra vacía de 3
 * letras o más vale 1; una de 1 o 2 letras (`to`, `do`, `in`, `ve`, `en`)
 * vale 0,5, porque las cortas se cruzan con el otro idioma ("ve a
 * configuración", "error en to do list") o con siglas.
 */
const SENAL_MINIMA_IDIOMA = 1;

/**
 * Qué idioma parece tener una consulta, contando sus palabras vacías de cada
 * idioma. Devuelve el que junta más, o `null` si no llega a la señal mínima
 * (una consulta de dos sustantivos no tiene ninguna). No es un detector
 * general: es lo mínimo para que una pregunta en inglés sin `idioma` no se
 * busque con el analizador del castellano. Las palabras que están en las dos
 * listas (`a`, `me`) no suman.
 *
 * SÓLO PALABRAS ENTERAS. Se parte por espacios y se sacan los signos de los
 * bordes; un token que todavía tiene `_ . - / @` adentro es un identificador o
 * una sigla (`in_invoice`, `is_company`, `to_pay`, `on-premise`, `S.A.`) y no
 * se mira: partido, deja `in`, `is`, `to`, `on`, `s` sueltos, que son palabras
 * vacías del inglés en una consulta en castellano.
 */
export function detectarIdioma(q, idiomas = Object.keys(ANALIZADORES)) {
  const listas = { es: STOPWORDS, en: STOPWORDS_EN };
  const palabras = String(q || '')
    .split(/[\n\r\p{Z}]+/u)
    .map((t) => t.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, ''))
    .filter((t) => t && !/[\p{P}\p{S}]/u.test(t))
    .map(normalizarTermino)
    .filter(Boolean);
  const cuenta = idiomas.map((id) => [
    id,
    palabras
      .filter((p) => listas[id]?.has(p) && !idiomas.some((o) => o !== id && listas[o]?.has(p)))
      .reduce((suma, p) => suma + (p.length >= 3 ? 1 : 0.5), 0),
  ]);
  cuenta.sort((a, b) => b[1] - a[1]);
  if (!cuenta.length) return null;
  const [primero, segundo] = [cuenta[0][1], cuenta[1]?.[1] ?? 0];
  if (primero < SENAL_MINIMA_IDIOMA || primero - segundo < SENAL_MINIMA_IDIOMA) return null;
  return cuenta[0][0];
}

/**
 * El código de un idioma como lo compara el motor: sin espacios, en
 * minúsculas y sin la región (`'EN'`, `' en'`, `'en-US'`, `'es_AR'` → `en`,
 * `es`). `null` si no hay nada. Se aplica al `idioma` que llega por parámetro y
 * a los que declara el índice.
 */
export function normalizarIdioma(valor) {
  if (valor == null) return null;
  const base = String(valor).trim().toLowerCase().split(/[-_]/)[0];
  return base || null;
}

// ──────────────────────────────────────────────────────── carga del índice

const CAMPOS_INDEXADOS = ['title', 'keywords', 'headingsText', 'description', 'body'];

/**
 * Campo aparte con las raíces (`raizDe`) de título, keywords, headings y
 * descripción. NO del cuerpo: medido, sumar el cuerpo trae más ruido que
 * recall y deshace la ganancia. No entra en la búsqueda normal (ver
 * `searchOptions.fields`): sólo lo consulta `recuperar()`, con su propio
 * `processTerm`.
 */
const CAMPO_RAICES = 'raices';

// Boost por campo: título y keywords arriba (las keywords son el vocabulario
// del usuario, nutrido de las queries reales — spec §La búsqueda).
const BOOST = {
  title: 6,
  keywords: 5,
  headingsText: 3,
  description: 2,
  body: 1,
  // Menos que el cuerpo: una coincidencia por raíz suma, pero nunca le gana a
  // la misma palabra escrita igual.
  [CAMPO_RAICES]: 0.5,
};

/**
 * Largo mínimo de un término de la query para buscarlo también por prefijo.
 *
 * Un término corto expande a cientos de palabras del índice ("i" → 635 en
 * oba-docs, "in" → 414, "do" → 46) y MiniSearch suma el puntaje de CADA una:
 * un artículo largo junta decenas de coincidencias de prefijo y sube al top-3
 * de consultas que no tienen nada que ver (`integraciones/proxy-blocking` y
 * `legal/terms` en tuqui-docs). Con 4 el prefijo sigue cubriendo lo que tiene
 * que cubrir (`factura` → «facturación», `cobr` → «cobros»); lo que se pierde
 * es el prefijo de términos de 3 letras. Medido con 3, 4, 5 y 6 con el banco
 * (`bench/`).
 */
export const LARGO_MINIMO_PREFIJO = 4;

const prefijosPorIdioma = new Map();
function conPrefijoDe(idioma) {
  if (!prefijosPorIdioma.has(idioma)) {
    const minimo = FLEXION[idioma]?.prefijoMinimo ?? LARGO_MINIMO_PREFIJO;
    prefijosPorIdioma.set(idioma, (termino) => termino.length >= minimo);
  }
  return prefijosPorIdioma.get(idioma);
}

const CAMPOS_GUARDADOS_BASE = ['slug', 'title', 'description', 'url', 'headings', 'seccion'];

/**
 * El idioma del corpus, y si hay más de uno. Dos formas, excluyentes:
 *
 *   · `build.idioma: 'en'` (o nada): corpus de UN idioma. Sólo elige el
 *     analizador; sin el campo es `es`, que es lo que había, y el motor se
 *     comporta exactamente como antes. El código se normaliza
 *     (`normalizarIdioma`: `ES`, `es-AR` → `es`) y, si no hay analizador para
 *     él, se usa el castellano, como en v0.19.0.
 *   · `build.idiomas: { default, valores: [{id, label}] }`: corpus en varios
 *     idiomas (schemaVersion 2). Cada artículo trae `idioma` (uno de `valores`)
 *     y, si tiene traducción, `traduccion`: una clave que comparten las
 *     versiones del mismo artículo en cada idioma. `default` es el idioma que
 *     gana cuando nadie lo pide ni se puede detectar. Los códigos se
 *     normalizan igual, y acá un idioma sin analizador no carga.
 *
 * NO ES UN EJE. El eje discrimina el mismo contenido por una dimensión del
 * dominio (versión, project) y viaja en el `id` y en los filtros; el idioma
 * cambia el ANALIZADOR, que en MiniSearch es de todo el índice. Por eso no es
 * un filtro sobre un índice combinado sino un índice por idioma: el castellano
 * se indexa con las mismas opciones y los mismos documentos que si estuviera
 * solo, y rankea igual por construcción.
 */
export function politicaDeIdioma(build) {
  const declarado = build?.idiomas;
  if (declarado == null) {
    // Compat con v0.19.0, que no miraba `build.idioma`: un índice de un idioma
    // cuyo código no tiene analizador (`pt`, o `es-AR` antes de normalizar)
    // se sigue leyendo con el castellano, como entonces, en vez de no cargar.
    const pedido = normalizarIdioma(build?.idioma) ?? 'es';
    const unico = ANALIZADORES[pedido] ? pedido : 'es';
    return { multi: false, declarado: false, default: unico, valores: [{ id: unico, label: unico }], ids: [unico] };
  }
  if (build?.idioma != null) {
    throw new Error(
      'el índice declara `build.idioma` y `build.idiomas` a la vez: un corpus es de un idioma ' +
        '(`idioma`) o de varios (`idiomas`), no las dos cosas.',
    );
  }
  if (typeof declarado !== 'object' || Array.isArray(declarado) || !Array.isArray(declarado.valores) || !declarado.valores.length) {
    throw new Error('`build.idiomas` tiene que ser { default, valores: [{ id, label }] } con al menos un valor.');
  }
  const valores = declarado.valores.map((v, i) => {
    const crudo = typeof v === 'string' ? v : v?.id;
    const id = normalizarIdioma(crudo);
    if (!id) throw new Error(`\`build.idiomas.valores[${i}]\` no tiene \`id\`: el índice está mal emitido.`);
    analizadorDe(id);
    return { id, label: String((typeof v === 'object' && v.label) || crudo) };
  });
  const ids = valores.map((v) => v.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error(`\`build.idiomas.valores\` repite un idioma (${ids.join(', ')}): la región no cuenta, \`es-AR\` y \`es\` son el mismo.`);
  }
  const porDefecto = normalizarIdioma(declarado.default) ?? ids[0];
  if (!ids.includes(porDefecto)) {
    throw new Error(`\`build.idiomas.default\` = ${JSON.stringify(declarado.default)} no está en \`valores\` (${ids.join(', ')}).`);
  }
  // Varios idiomas = más de uno. Un `build.idiomas` con un solo valor se lee
  // como un índice de ese idioma: sin `idioma` en las respuestas ni en las
  // tools, el mismo criterio que usa el MCP (`mcp-handler.mjs`, `IDIOMAS`).
  return { multi: ids.length > 1, declarado: true, default: porDefecto, valores, ids };
}

/**
 * Las opciones con las que se construye el índice, en UNA llamada.
 *
 * POR QUÉ SE EXPORTA. El preprocesador de un corpus necesita construir el mismo
 * índice que este motor lee, y hasta acá los campos, los boosts y los campos
 * guardados eran constantes privadas de este archivo: para usarlas había que
 * copiarlas. Una configuración copiada diverge igual que el código copiado, y
 * este paquete ya pagó ese precio una vez — es lo que cuenta el docstring de
 * `lib/busqueda.cjs` sobre la config del tema copiada en tres repos.
 *
 * POR QUÉ DEVUELVE EL OBJETO ENTERO Y NO LAS CONSTANTES SUELTAS. Exportar
 * `CAMPOS_INDEXADOS`, `BOOST` y `CAMPOS_GUARDADOS_BASE` para que el llamador los
 * ensamble deja el ENSAMBLADO como un segundo lugar donde divergir: alcanza con
 * olvidarse el `processTerm` para que el índice emitido y el que este motor
 * construye tokenicen distinto, y eso no falla — devuelve otros resultados.
 * Acá el llamador no ensambla nada: `new MiniSearch(opcionesDelIndice(build))`.
 *
 * NO ES el `OPCIONES_DE_INDICE` que se borró en v0.8.0. Ese existía para que un
 * bin reconstruyera índices de LUNR con el pipeline del tema, y se fue porque
 * tenía cero consumidores. Esto es del motor propio y tiene uno.
 *
 * `build` es el bloque `build` del índice: de ahí sale la política del eje, que
 * decide qué campos se guardan además de los de base.
 */
export function opcionesDelIndice(build, idioma) {
  const politica = politicaDeEje(build);
  const lengua = idioma ?? politicaDeIdioma(build).default;
  const conRaices = raizIndexadaDe(lengua) != null;
  return {
    idField: 'id',
    fields: [...CAMPOS_INDEXADOS, ...(conRaices ? [CAMPO_RAICES] : [])],
    storeFields: [
      ...CAMPOS_GUARDADOS_BASE,
      ...(politica.campo ? [politica.campo] : []),
      ...politica.camposDominio,
    ],
    // La misma función al indexar y al buscar (MiniSearch reusa este
    // processTerm en `search()` mientras no se pise en searchOptions). Es la
    // del idioma de ESTE MiniSearch: con idiomas hay uno por idioma.
    processTerm: analizadorDe(lengua),
    tokenize: tokenizar,
    searchOptions: {
      // El campo de raíces tiene su propio `processTerm` y lo consulta sólo
      // `recuperar()`: con el de los demás campos no matchearía nada útil.
      fields: [...CAMPOS_INDEXADOS],
      boost: { ...BOOST },
      prefix: conPrefijoDe(lengua),
      // El fuzzy NO se fija acá: lo decide cada llamada según su perfil (ver
      // `PERFIL`). MiniSearch FUSIONA las opciones de `search()` sobre estas
      // —verificado: pasar sólo `fuzzy` no pierde `boost` ni `prefix`—, así que
      // el default de acá vale para quien no lo pise.
      fuzzy: false,
    },
  };
}

/**
 * La regla del lector (contrato-indice.md §4). Tirar y no degradar: los
 * lectores viejos tenían fallbacks blandos que convertían un índice
 * equivocado en un índice que responde mal.
 */
function verificarContrato(crudo) {
  if (!Number.isInteger(crudo?.schemaVersion)) {
    throw new Error(
      'índice sin `schemaVersion`: lo emitió un build pre-unificación. ' +
        'Corré el build del paquete actual.',
    );
  }
  if (crudo.schemaVersion > INDICE_SOPORTADO) {
    throw new Error(
      `el índice declara schemaVersion ${crudo.schemaVersion} y esta plataforma lee hasta ` +
        `${INDICE_SOPORTADO}: actualizá @ingadhoc/docs-platform en este repo.`,
    );
  }
  // El guard de los motores viejos es el schemaVersion: un índice con idiomas
  // en 1 lo leería un motor anterior a los idiomas, que los mezcla sin avisar.
  if (crudo.build?.idiomas != null && crudo.schemaVersion < 2) {
    throw new Error(
      'el índice declara `build.idiomas` con schemaVersion 1: un índice con idiomas sale en ' +
        'schemaVersion 2, para que un motor que no sabe de idiomas lo rechace en vez de mezclarlos.',
    );
  }
  // Los dos artefactos del build difieren SÓLO en la presencia de `body` y son
  // indistinguibles por contenido. Si la función MCP termina leyendo la copia
  // estática, `leer()` devolvería `body: ''` con `encontrado: true`: artículos
  // vacíos con cara de artículo. Con el flag, falla fuerte y con nombre.
  if (crudo.build?.conCuerpo === false) {
    throw new Error(
      'este índice viene sin `body` (`build.conCuerpo: false`, es la copia estática de ' +
        '`site/static/agente/`): la función MCP necesita `api/_generated/index.json`.',
    );
  }
}

/**
 * Los valores del eje declarados por la config vía el build. Con el contrato
 * versionado la forma está fijada (`{id, label?}`), así que el lector NO
 * adivina: un valor sin `id` es un índice mal emitido y se dice.
 * Sólo los valores ACTIVOS viajan al índice: los apagados no son contenido,
 * son registro (contrato-indice.md §3.3).
 */
function ejeDeclarado(politica) {
  return politica.valoresDeclarados.map((valor, i) => {
    if (!valor || typeof valor !== 'object' || !valor.id) {
      throw new Error(`\`build.eje.valores[${i}]\` no tiene \`id\`: el índice está mal emitido.`);
    }
    return { id: String(valor.id), label: String(valor.label ?? valor.id) };
  });
}

/** The index and query tokenizer: MiniSearch's default split, keeping one-letter compounds whole. */
const tokenizar = (texto) => String(texto).match(PALABRA) ?? [];

/** El grupo de traducciones de un artículo: su doc set y su clave `traduccion`. */
const claveDeTraduccion = (articulo) => `${articulo.docSet ?? '*'}::${articulo.traduccion}`;

/** El texto del campo `raices`: las raíces de los campos cortos, separadas por espacio. */
function textoDeRaices(articulo, raizIndexada) {
  const texto = [
    articulo.title,
    (articulo.keywords || []).join(' '),
    (articulo.headings || []).map((h) => h.text).join(' '),
    articulo.description,
  ]
    .filter(Boolean)
    .join(' ');
  return tokenizar(texto).map(raizIndexada).filter(Boolean).join(' ');
}

/**
 * El índice en memoria a partir del JSON que emite el build: verifica el
 * contrato y arma un MiniSearch por idioma, con las raíces calculadas acá.
 *
 * `origin` hace absolutas las URLs de la respuesta (vacío = relativas).
 * `audiencia` es el respaldo para un índice que no la declara en `build`.
 */
export function construirIndice(crudo, { origin = '', audiencia } = {}) {
  verificarContrato(crudo);

  const articulos = Array.isArray(crudo.articulos) ? crudo.articulos : [];
  const politica = politicaDeEje(crudo.build);
  const idiomas = politicaDeIdioma(crudo.build);

  // El `id` lo EMITE el build (`${eje ?? '*'}::${slug}`, diseno-eje.md §2). El
  // lector no lo compone: que el identificador se invente en el lector es como
  // los tres repos emitían de hecho ids `"null::relacion/…"`.
  for (const articulo of articulos) {
    if (!articulo.id) {
      throw new Error(
        `el artículo "${articulo.slug}" viene sin \`id\`: lo emite el build ` +
          '(`${eje ?? "*"}::${slug}`) y el lector no lo compone. Corré el build del paquete actual.',
      );
    }
  }

  if (idiomas.declarado) {
    const vistosId = new Set();
    for (const articulo of articulos) {
      // El mismo código que `build.idiomas` (`EN`, `en-US` → `en`).
      if (articulo.idioma != null) articulo.idioma = normalizarIdioma(articulo.idioma);
      if (!idiomas.ids.includes(articulo.idioma)) {
        throw new Error(
          `el artículo "${articulo.slug}" trae idioma ${JSON.stringify(articulo.idioma)}, que no está en ` +
            `\`build.idiomas.valores\` (${idiomas.ids.join(', ')}): con idiomas, cada artículo declara el suyo.`,
        );
      }
      // Dos idiomas pueden compartir slug (`legal/privacy` en los dos): el `id`
      // no, porque `porId` es uno para todo el índice.
      if (vistosId.has(articulo.id)) {
        throw new Error(
          `el id ${JSON.stringify(articulo.id)} se repite: con idiomas el build lo emite con el idioma ` +
            'adelante (`${idioma}:${eje ?? "*"}::${slug}`), porque el mismo slug puede existir en dos idiomas.',
        );
      }
      vistosId.add(articulo.id);
    }
  }

  const vistosPorSlug = new Map();
  /**
   * Con doc sets, `leer({slug})` NO gana una segunda dimensión de ambigüedad —
   * y eso no es suerte, es un invariante que se verifica acá.
   *
   * Un doc set agrupa secciones, y la sección es el primer segmento del slug:
   * `manual/…` nunca puede ser también `novedades/…`. Por eso el `id` sigue
   * siendo `${eje}::${slug}` sin tocar el formato, y `leer()` sigue teniendo UNA
   * regla y no un `if` por doc set.
   *
   * QUÉ AGREGA ESTE CHEQUEO SOBRE LO QUE YA HAY. MiniSearch también rechaza dos
   * documentos con el mismo `id`, así que el caso no pasaba desapercibido — pero
   * su mensaje es `duplicate ID 19::manual/…`, que no dice ni que hay doc sets
   * ni dónde mirar. Acá se falla antes y con la causa: casi siempre es una
   * sección declarada en dos `docSets.secciones`.
   */
  for (const articulo of articulos) {
    const clave = `${idiomas.multi ? `${articulo.idioma}:` : ''}${articulo[politica.campo] ?? '*'}::${articulo.slug}`;
    const previo = vistosPorSlug.get(clave);
    if (previo !== undefined && previo !== (articulo.docSet ?? null)) {
      throw new Error(
        `el índice trae el slug ${JSON.stringify(articulo.slug)} en más de un doc set ` +
          `(${JSON.stringify(previo)}, ${JSON.stringify(articulo.docSet ?? null)}) para el mismo ` +
          'valor de eje. Un doc set agrupa secciones y la sección es el primer segmento del slug: ' +
          'dos doc sets no pueden compartir un slug. Revisá `docSets.secciones` en el contrato del ' +
          'corpus — si dos doc sets declaran la misma sección, el build las emite mezcladas.',
      );
    }
    vistosPorSlug.set(clave, articulo.docSet ?? null);
  }

  const paraIndexar = (raizIndexada) => (articulo) => ({
    ...articulo,
    keywords: (articulo.keywords || []).join(' '),
    headingsText: (articulo.headings || []).map((h) => h.text).join(' '),
    body: articulo.body || '',
    ...(raizIndexada ? { [CAMPO_RAICES]: textoDeRaices(articulo, raizIndexada) } : {}),
  });

  // Un MiniSearch por idioma, cada uno con su analizador y SÓLO sus
  // documentos: las estadísticas de BM25 (cantidad de documentos, largo medio
  // de cada campo) son las de ese idioma, así que el castellano de un índice
  // bilingüe rankea igual que el de un índice que sólo tuviera castellano.
  // Sin idiomas hay uno solo, con los mismos documentos y opciones de siempre.
  const porIdioma = new Map();
  for (const id of idiomas.ids) {
    const mini = new MiniSearch(opcionesDelIndice(crudo.build, id));
    const propios = idiomas.multi ? articulos.filter((a) => a.idioma === id) : articulos;
    const raiz = raizIndexadaDe(id);
    mini.addAll(propios.map(paraIndexar(raiz)));
    porIdioma.set(id, { idioma: id, mini, procesar: analizadorDe(id), raiz, articulos: propios, porPais: articulosPorPais(propios), slugs: new Set(propios.map((a) => a.slug)).size });
  }
  const mini = porIdioma.get(idiomas.default).mini;

  // Las traducciones: `traduccion` es la clave que comparten las versiones del
  // mismo artículo en cada idioma. La emite el build (en tuqui-docs, el nombre
  // del archivo en `es/`); el motor no empareja por slug ni por título. El
  // grupo es por doc set y clave, y adentro, por idioma, los artículos de cada
  // valor del eje: el valor NO va en la clave, porque un artículo fuera del
  // eje (`eje: null`) tiene que emparejar con su traducción versionada. Cuál
  // de cada idioma corresponde lo decide `traduccionDe`.
  const traducciones = new Map();
  if (idiomas.multi) {
    for (const articulo of articulos) {
      if (articulo.traduccion == null) continue;
      const clave = claveDeTraduccion(articulo);
      if (!traducciones.has(clave)) traducciones.set(clave, new Map());
      const grupo = traducciones.get(clave);
      if (!grupo.has(articulo.idioma)) grupo.set(articulo.idioma, []);
      const mismos = grupo.get(articulo.idioma);
      const valor = articulo[politica.campo] ?? null;
      const previo = mismos.find((a) => (a[politica.campo] ?? null) === valor);
      if (previo) {
        throw new Error(
          `la clave de traducción ${JSON.stringify(articulo.traduccion)} tiene dos artículos en ` +
            `"${articulo.idioma}" (${previo.slug}, ${articulo.slug}): una traducción ` +
            'empareja UN artículo por idioma y valor del eje.',
        );
      }
      mismos.push(articulo);
    }
  }

  const porId = new Map(articulos.map((a) => [a.id, a]));
  const porSlug = new Map();
  for (const articulo of articulos) {
    if (!porSlug.has(articulo.slug)) porSlug.set(articulo.slug, []);
    porSlug.get(articulo.slug).push(articulo);
  }


  const declarados = ejeDeclarado(politica);
  const labels = new Map(declarados.map((p) => [p.id, p.label]));

  // Orden del eje: descendente para versiones ("la última primero"),
  // alfabético para projects — entre projects no hay "el más nuevo".
  const valores = politica.campo
    ? [...new Set(articulos.map((a) => a[politica.campo]))].filter(Boolean).sort()
    : [];
  if (politica.orden === 'desc') valores.reverse();

  return {
    build: crudo.build || {},
    schemaVersion: crudo.schemaVersion,
    eje: politica,
    buildId: crudo.build?.generatedAt || 'desconocido',
    // `audiencia` es la clave del contrato, en castellano y una sola (dos
    // claves para el mismo dato es la doble fuente que se pudre). El fallback
    // a la del entorno es para un índice viejo o a medio generar — no es un
    // segundo nombre del mismo campo.
    audiencia: crudo.build?.audiencia || audiencia || 'desconocida',
    origin: String(origin || '').replace(/\/+$/, ''),
    mapa: crudo.mapa || [],
    articulos,
    valoresDeEje: valores,
    ejeDeclarado: declarados,
    labelDeEje: (id) => labels.get(id) || id,
    mini,
    porId,
    porSlug,
    idiomas,
    porIdioma,
    traducciones,
  };
}

/**
 * URL canónica absoluta. El índice trae rutas relativas al sitio (`/19/...`,
 * `/adhoc-way/...`); el origin lo pasa quien construye el índice (en el MCP,
 * DOCS_URL — ver `indice.mjs`). Sin origin la URL queda relativa: citable
 * dentro del sitio pero no pegable en un ticket. Es lo que quiere el buscador
 * del navegador, que corre adentro del sitio.
 */
function absoluta(url, origin) {
  if (!url) return url;
  return origin ? origin + url : url;
}

function comoLista(valor) {
  if (valor == null) return null;
  const lista = Array.isArray(valor) ? valor : [valor];
  const limpia = lista.filter((v) => v != null && String(v).length > 0).map(String);
  return limpia.length ? limpia : null;
}

// ──────────────────────────────────────────────────────────── filtros duros

/**
 * Los campos por los que se puede filtrar duro en este corpus, con el NOMBRE
 * que ve el consumidor (`version`/`project`, no `eje`).
 */
function camposDeFiltro(politica) {
  return [...(politica.param ? [politica.param] : []), 'seccion', ...politica.filtrosDominio];
}

/**
 * Filtros duros por metadata. NO son términos de la query: un artículo que
 * no cumple queda afuera, no rankeado más abajo. El del eje es el que
 * manda — preguntar por la 19 nunca devuelve la 18 sin decirlo, y preguntar
 * por `oba` nunca devuelve `odumbo`.
 */
function pasaFiltros(articulo, filtros, politica) {
  const { campo, param } = politica;
  if (campo && filtros[param]) {
    // Fix #12 de oba-docs, generalizado con `politica.comodin`: un artículo
    // FUERA DEL EJE llega con `eje: null` (no declara valor porque aplica a
    // todos). `String(null)` es "null", que no está en ninguna lista de
    // valores: sin este caso, filtrar por versión lo excluía siempre — y la
    // skill del agente consumidor le ordena filtrar SIEMPRE por versión, así
    // que TODO el contenido cross-version (`relacion/`) quedaba invisible en
    // la práctica. Con eje `project` el comodín está APAGADO: un doc sin
    // project no es "de todos los projects".
    const valor = articulo[campo];
    const comodin = politica.comodin && valor == null;
    if (!comodin && !filtros[param].includes(String(valor))) return false;
  }
  if (filtros.seccion && !filtros.seccion.includes(articulo.seccion)) return false;
  for (const dominio of politica.filtrosDominio) {
    if (!filtros[dominio]) continue;
    const propios = articulo[dominio];
    const lista = propios == null ? [] : Array.isArray(propios) ? propios : [propios];
    // El MISMO Fix #12, una faceta más abajo. Una faceta COMODÍN (`paises`)
    // significa "todos" cuando el artículo no declara nada: una página
    // universal tiene que devolverse bajo cualquier filtro de país, o filtrar
    // por UY borra todo el contenido que no es de ningún país en particular —
    // que es la mayoría del manual. El tag excluye; la ausencia nunca oculta.
    // `modules` conserva la semántica opuesta: sin módulos declarados, no
    // matchea ningún filtro de módulo.
    if (lista.length === 0 && politica.dominiosComodin?.has(dominio)) continue;
    if (!filtros[dominio].some((m) => lista.map(String).includes(String(m)))) return false;
  }
  return true;
}

function normalizarFiltros(args, politica) {
  const filtros = {};
  for (const campo of camposDeFiltro(politica)) filtros[campo] = comoLista(args[campo]);
  return filtros;
}

function hitDe(resultado, politica, origin) {
  const hit = {
    slug: resultado.slug,
    title: resultado.title,
    description: resultado.description,
    url: absoluta(resultado.url, origin),
    seccion: resultado.seccion,
    // Sólo el esqueleto del artículo, para decidir si el hit sirve; el
    // deep-link de lo que matcheó viaja en `ancla`/`urlAncla`.
    ...headingsDelHit(resultado.headings || []),
    score: Math.round(resultado.score * 1000) / 1000,
    // Qué parte del peso de los términos de la query cubre este hit (ver
    // `recuperar()`): 1 en `and` y en `rescate-de-tipeo`, menos en `or-fallback`
    // y en los parciales de `and-relajado`.
    cobertura: coberturaPublicada(resultado.cobertura ?? 1),
  };
  // El valor del eje viaja con la palabra del dominio: `version: "19"`.
  if (politica.campo) hit[politica.param] = resultado[politica.campo];
  for (const campo of politica.camposDominio) {
    // `paises: null` en el hit NO es "no sé": es "aplica a todos los países".
    // Por eso no se normaliza a `[]` como `modules` — un array vacío se lee
    // como "ningún país" y es justo lo contrario.
    hit[campo] = resultado[campo] ?? (campo === 'modules' ? [] : null);
  }
  return hit;
}

/**
 * Los headings de un hit: los del nivel más alto bajo el título (h2, o h3 si
 * el artículo no tiene h2), hasta `HEADINGS_POR_HIT`. Hasta v0.20.0 viajaban
 * todos, y eran entre el 25 y el 63 % de la respuesta de `buscar()`.
 * `headingsOmitidos` dice cuántos quedaron afuera, para que el agente sepa que
 * `leer()` tiene más.
 */
function headingsDelHit(headings) {
  const debajo = headings.filter((h) => h.level >= 2);
  const nivel = Math.min(...debajo.map((h) => h.level));
  const elegidos = debajo.filter((h) => h.level === nivel).slice(0, HEADINGS_POR_HIT);
  const omitidos = debajo.length - elegidos.length;
  return omitidos ? { headings: elegidos, headingsOmitidos: omitidos } : { headings: elegidos };
}

// ──────────────────────────────────────────────── fragmento y ancla del hit

/** Tope del `fragmento` de un hit, contando los "…" de los bordes. */
export const LARGO_FRAGMENTO = 280;

/** Cuánto contexto va ANTES del término que ancla la ventana. El resto va
 *  después: una oración se entiende mejor por lo que sigue que por lo previo. */
const CONTEXTO_PREVIO = 60;

/** Cuánto se permite correr un borde de la ventana para caer en un espacio.
 *  Más allá, se corta por caracteres: un tramo largo sin espacios no puede
 *  llevarse la ventana lejos del término. */
const MARGEN_DE_PALABRA = 20;

/** Las palabras de un texto: la partición del tokenizer por default de
 *  MiniSearch (`[\n\r\p{Z}\p{P}]+`), salvo que `e-ticket` queda entera. Es la
 *  misma con la que se indexa (`tokenizar`): si partieran distinto, el término
 *  que el índice matcheó podría no aparecer al recorrer el cuerpo. */
const PALABRA = /(?:(?<![\p{L}\p{M}\p{N}])[eE]\p{M}*-(?=\p{L}))?[^\n\r\p{Z}\p{P}]+/gu;

/**
 * Una línea de markdown, en el texto que lee una persona. No es un parser: es
 * lo mínimo para que el fragmento no llegue con ruido — links a su texto,
 * imágenes y tags de componentes (MDX/Mintlify) afuera, sin énfasis, sin
 * backticks, sin marcas de lista, cita ni tabla. Lo que sobreviva de más es
 * texto que igual se entiende.
 *
 * Las clases negadas excluyen también el delimitador que ABRE (`[^\[\]]`,
 * `[^()]`, `[^<>]`): así cada intento de match termina en el próximo `[`, `(`
 * o `<`, y una línea con miles sin cerrar es lineal y no cuadrática.
 */
function textoPlano(linea) {
  // a table separator row (`| --- | :---: |`) or a horizontal rule has no text
  if (esSeparador(linea)) return '';
  return linea
    .replace(/!\[[^\[\]]*\]\([^()]*\)/g, ' ')
    .replace(/\[([^\[\]]*)\]\([^()]*\)/g, '$1')
    .replace(/<\/?[A-Za-z][^<>]*>/g, ' ')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*(?:>\s*)+/, '')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Two linear checks instead of one regex: nested quantifiers here backtrack
// exponentially on a long run of dashes followed by text.
const esSeparador = (linea) => /^[\s|:-]*$/.test(linea) && linea.includes('---');

/** Texto de heading comparable: sin markdown, sin id explícito `{#…}`,
 *  normalizado como el motor (minúsculas, sin tildes). */
function claveDeHeading(texto) {
  return normalizarTermino(textoPlano(texto.trimEnd().replace(/\{#[^{}]*\}$/, '')));
}

/**
 * Parte el cuerpo en bloques de texto plano, uno por heading h2/h3, cada uno
 * con su ancla (`null` para lo que está antes del primero). Los h4 en adelante
 * no abren bloque: quedan bajo el h2/h3 que los contiene, que es lo que un link
 * con `#` puede señalar con sentido.
 *
 * EL ANCLA SALE DE `articulo.headings`, NO SE RECALCULA. El id lo emitió el
 * build con las reglas de slug del sitio (Mintlify y Docusaurus no slugifican
 * igual), y un id recalculado acá sería un link que parece bueno y no abre. Se
 * aparea por texto normalizado y, si el texto no coincide —un heading con
 * markdown que el build limpió distinto—, por orden de aparición.
 *
 * Las líneas de código dentro de un fence cuentan como texto (el término puede
 * estar sólo ahí) pero nunca abren bloque: un `## ` adentro de un fence es
 * código, no un heading.
 */
function bloquesDelCuerpo(articulo) {
  let bloques = bloquesPorArticulo.get(articulo);
  if (!bloques) {
    bloques = partirCuerpo(articulo);
    bloquesPorArticulo.set(articulo, bloques);
  }
  return bloques;
}

/** El índice no cambia en el proceso: los bloques de un artículo se calculan
 *  una vez. `WeakMap` para que un `_resetIndice()` los suelte con el índice. */
const bloquesPorArticulo = new WeakMap();

/** Solo para tests: los bloques memorizados de un artículo. */
export const _bloquesDelCuerpo = (articulo) => bloquesDelCuerpo(articulo);

/**
 * Las líneas del cuerpo con su posición, con la regla de los builds para
 * fences y headings (`extraerHeadings` de oba-docs): un fence cierra sólo con
 * el mismo carácter y un largo igual o mayor al que lo abrió, y un heading ATX
 * tiene texto. La línea que abre o cierra un fence sale con `fence: true`; las
 * de adentro, con `heading: null`.
 */
function* lineasDelCuerpo(body) {
  let fence = null;
  let pos = 0;
  for (const cruda of String(body || '').split('\n')) {
    const inicio = pos;
    pos += cruda.length + 1;
    const linea = cruda.endsWith('\r') ? cruda.slice(0, -1) : cruda;
    const marca = /^\s*(`{3,}|~{3,})/.exec(linea);
    if (marca) {
      const ch = marca[1][0];
      const largo = marca[1].length;
      if (!fence) fence = { ch, largo };
      else if (ch === fence.ch && largo >= fence.largo) fence = null;
      yield { linea, inicio, fence: true, heading: null };
      continue;
    }
    const h = fence ? null : /^(#{1,6})\s+(.+?)\s*$/.exec(linea);
    yield { linea, inicio, fence: false, heading: h ? { nivel: h[1].length, texto: h[2] } : null };
  }
}

function partirCuerpo(articulo) {
  const headings = (articulo.headings || []).filter((h) => h.level === 2 || h.level === 3);
  let siguiente = 0;
  const bloques = [{ ancla: null, titulo: '', lineas: [] }];
  for (const { linea, fence, heading } of lineasDelCuerpo(articulo.body)) {
    if (fence) continue;
    if (heading && (heading.nivel === 2 || heading.nivel === 3)) {
      const clave = claveDeHeading(heading.texto);
      let i = headings.findIndex((h, j) => j >= siguiente && claveDeHeading(h.text) === clave);
      if (i < 0 && siguiente < headings.length) i = siguiente;
      const h = i >= 0 ? headings[i] : null;
      if (i >= 0) siguiente = i + 1;
      bloques.push({ ancla: h ? { id: h.id, text: h.text } : null, titulo: textoPlano(heading.texto), lineas: [] });
      continue;
    }
    // El h1 repite el título del artículo: no es cuerpo que valga citar.
    if (heading && heading.nivel === 1) continue;
    const plano = textoPlano(heading ? heading.texto : linea);
    if (plano) bloques.at(-1).lineas.push(plano);
  }
  return bloques.map((b) => ({ ancla: b.ancla, titulo: b.titulo, texto: b.lineas.join(' ') }));
}

/**
 * Los headings del cuerpo con su posición, apareados con `articulo.headings`
 * por la misma regla que `partirCuerpo` (texto normalizado y, si no coincide,
 * orden de aparición), pero de todos los niveles: una sección se pide por
 * cualquier ancla que el artículo publique.
 */
function headingsDelCuerpo(articulo) {
  const publicados = articulo.headings || [];
  const out = [];
  let siguiente = 0;
  for (const { inicio, heading } of lineasDelCuerpo(articulo.body)) {
    if (!heading) continue;
    const { nivel } = heading;
    const clave = claveDeHeading(heading.texto);
    let i = publicados.findIndex((h, j) => j >= siguiente && claveDeHeading(h.text) === clave);
    // Por orden sólo con el mismo nivel: un h1 que el build no publica no puede
    // llevarse el ancla del primer h2.
    if (i < 0 && publicados[siguiente]?.level === nivel) i = siguiente;
    if (i >= 0) siguiente = i + 1;
    out.push({ nivel, inicio, publicado: i >= 0 ? publicados[i] : null });
  }
  return out;
}

/** Lo que el agente pasa como ancla, en el `id` de un heading: acepta `#id` y la `urlAncla` entera. */
function idDeAncla(ancla) {
  let id = String(ancla).trim();
  if (id.includes('#')) id = id.slice(id.lastIndexOf('#') + 1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // Un `%` suelto no es un escape: el id queda como vino.
  }
  return id;
}

/**
 * La sección de `ancla` en el cuerpo: desde su heading hasta el siguiente de
 * igual o mayor nivel. `null` si el artículo no publica esa ancla; `{ heading,
 * texto: null }` si la publica pero no se la encuentra en el cuerpo (un heading
 * que el build sacó de un componente, por ejemplo).
 */
function seccionDeAncla(articulo, ancla) {
  const id = idDeAncla(ancla);
  const publicados = articulo.headings || [];
  const heading =
    publicados.find((h) => h.id === id) ??
    publicados.find((h) => normalizarTermino(String(h.id)) === normalizarTermino(id)) ??
    null;
  if (!heading) return null;
  const enCuerpo = headingsDelCuerpo(articulo);
  const i = enCuerpo.findIndex((h) => h.publicado === heading);
  if (i < 0) return { heading, texto: null, subheadings: [] };
  const desde = enCuerpo[i];
  const hasta = enCuerpo.slice(i + 1).find((h) => h.nivel <= desde.nivel);
  const body = String(articulo.body || '');
  const subheadings = enCuerpo
    .slice(i + 1, hasta ? enCuerpo.indexOf(hasta) : enCuerpo.length)
    .map((h) => h.publicado)
    .filter(Boolean);
  return { heading, texto: body.slice(desde.inicio, hasta ? hasta.inicio : body.length).trimEnd(), subheadings };
}

/** Las apariciones de los términos buscados en un texto: posición y término. */
function apariciones(texto, terminos, procesar = procesarTermino) {
  const out = [];
  for (const m of texto.matchAll(PALABRA)) {
    const t = procesar(m[0]);
    if (t && terminos.has(t)) out.push({ pos: m.index, largo: m[0].length, termino: t });
  }
  return out;
}

/** The index terms a hit matched: exact (with prefix and fuzzy already resolved) and by root. */
function resaltarDe(resultado, idioma) {
  const terminos = [];
  const raices = [];
  for (const [termino, campos] of Object.entries(resultado.match || {})) {
    if (campos.some((c) => c !== CAMPO_RAICES)) terminos.push(termino);
    if (campos.includes(CAMPO_RAICES)) raices.push(termino);
  }
  return { idioma, terminos, raices };
}

/**
 * Where the terms of a hit's `resaltar` appear in `texto`, as `{ pos, largo }`
 * over whole words. Same analyzer as the index, so stopwords and partial words
 * are never marked.
 */
export function ubicarTerminos(texto, { idioma = 'es', terminos = [], raices = [] } = {}) {
  const procesar = analizadorDe(idioma);
  const raiz = raices.length ? raizIndexadaDe(idioma) : null;
  const exactos = new Set(terminos);
  const deRaiz = new Set(raices);
  const out = [];
  for (const m of String(texto ?? '').matchAll(PALABRA)) {
    const t = procesar(m[0]);
    // A term that matched both exactly and by root comes back only as a root:
    // MiniSearch's OR merges `match` per term and the second field list wins.
    const exacto = t && (exactos.has(t) || deRaiz.has(t));
    if (exacto || (raiz && deRaiz.has(raiz(m[0])))) out.push({ pos: m.index, largo: m[0].length });
  }
  return out;
}

const esAlto = (c) => c >= 0xd800 && c <= 0xdbff;
const esBajo = (c) => c >= 0xdc00 && c <= 0xdfff;

/**
 * Los bordes `[ini, fin)` de la ventana de `LARGO_FRAGMENTO` alrededor del
 * término en `pos` (de `largo` caracteres), contando los "…" que llevará.
 *
 * El término queda SIEMPRE adentro: cada borde busca un espacio a no más de
 * `MARGEN_DE_PALABRA` y, si no lo hay, corta por caracteres. Ningún borde
 * parte un par surrogate. Es la misma ventana que puntúa `fragmentoDe` y la
 * que devuelve `ventana`: si fueran distintas, el puntaje premiaría términos
 * que el fragmento no muestra.
 */
function limites(texto, pos, largo) {
  const total = texto.length;
  if (total <= LARGO_FRAGMENTO) return { ini: 0, fin: total };
  const lugar = (ini) => LARGO_FRAGMENTO - (ini > 0 ? 1 : 0) - 1;

  let ini = Math.max(0, pos - CONTEXTO_PREVIO);
  if (ini > 0) {
    const espacio = texto.lastIndexOf(' ', ini);
    if (espacio >= 0 && ini - espacio <= MARGEN_DE_PALABRA) ini = espacio + 1;
  }
  // Un término que no entra después de `ini` corre la ventana hacia él; si es
  // más largo que la ventana entera, arranca en él.
  if (pos + largo > ini + lugar(ini)) ini = Math.min(pos, pos + largo - lugar(1));
  if (ini > 0 && ini < total && esBajo(texto.charCodeAt(ini))) ini += 1;

  let fin = ini + lugar(ini);
  if (fin >= total) return { ini, fin: total };
  const espacio = texto.lastIndexOf(' ', fin);
  if (espacio >= pos + largo && fin - espacio <= MARGEN_DE_PALABRA) fin = espacio;
  if (esAlto(texto.charCodeAt(fin - 1))) fin -= 1;
  return { ini, fin };
}

/** Recorta `texto` a la ventana de `limites`, con "…" en cada borde cortado. */
function ventana(texto, pos, largo) {
  const { ini, fin } = limites(texto, pos, largo);
  return (ini > 0 ? '…' : '') + texto.slice(ini, fin).trim() + (fin < texto.length ? '…' : '');
}

/**
 * `fragmento`, `ancla` y `urlAncla` de un hit: el pedazo del cuerpo donde
 * aparece la consulta y el heading bajo el que cae, para que el agente pueda
 * citar el lugar exacto —y decidir si el hit sirve— sin `leer()` el artículo.
 *
 * QUÉ TÉRMINOS BUSCA. No re-procesa la query: usa `resultado.match`, que es lo
 * que MiniSearch matcheó y en qué campo. Así la comparación es la del motor por
 * construcción —normalizado, sin tildes, plural reducido, y con el prefijo ya
 * resuelto al término del índice—, y "el match fue sólo en el título" no hay
 * que adivinarlo: si ningún término matcheó en `body`, no hay fragmento.
 *
 * QUÉ APARICIÓN ELIGE. La primera de la ventana que junta MÁS términos
 * distintos de la consulta; a igual cantidad, la que los nombra más veces; y
 * entre ventanas empatadas en las dos cosas, la primera. "La primera
 * aparición de algún término" a secas elige mal justo en los artículos largos
 * que más lo necesitan: en la FAQ, `dos empresas claude` caía en la pregunta
 * sobre servidores de terceros (que nombra a Claude al pasar) y no en la que
 * habla de dos empresas.
 *
 * EL COSTO. Recorre el cuerpo entero, así que se llama sólo para los hits de
 * la página devuelta (≤ `PAGINA_BUSCAR`), nunca para todos los candidatos.
 */
function fragmentoDe(resultado, articulo, conCuerpo, procesar = procesarTermino, origin = '') {
  const nada = { fragmento: null, ancla: null, urlAncla: null };
  if (!conCuerpo || !articulo?.body) return nada;
  const terminos = new Set(
    Object.entries(resultado.match || {})
      .filter(([, campos]) => campos.includes('body'))
      .map(([termino]) => termino),
  );
  if (!terminos.size) return nada;

  const bloques = bloquesDelCuerpo(articulo);
  let mejor = null;
  for (const bloque of bloques) {
    const vistas = apariciones(bloque.texto, terminos, procesar);
    // Dos punteros sobre `vistas` (ordenadas por posición y sin solaparse,
    // así que los finales también están ordenados): la ventana de cada
    // aparición es vistas[lo, hi). Los bordes casi siempre avanzan, así que el
    // recorrido es lineal y no O(k²) con un término muy repetido.
    const cuenta = new Map();
    const sumar = (t, d) => {
      const n = (cuenta.get(t) || 0) + d;
      if (n) cuenta.set(t, n);
      else cuenta.delete(t);
    };
    let lo = 0;
    let hi = 0;
    let objLo = 0;
    let objHi = 0;
    for (const a of vistas) {
      const { ini, fin } = limites(bloque.texto, a.pos, a.largo);
      const termina = (i) => vistas[i].pos + vistas[i].largo;
      while (objLo < vistas.length && vistas[objLo].pos < ini) objLo += 1;
      while (objLo > 0 && vistas[objLo - 1].pos >= ini) objLo -= 1;
      while (objHi < vistas.length && termina(objHi) <= fin) objHi += 1;
      while (objHi > 0 && termina(objHi - 1) > fin) objHi -= 1;
      while (hi < objHi) sumar(vistas[hi++].termino, 1);
      while (lo > objLo) sumar(vistas[--lo].termino, 1);
      while (lo < objLo) sumar(vistas[lo++].termino, -1);
      while (hi > objHi) sumar(vistas[--hi].termino, -1);
      const puntaje = [cuenta.size, hi - lo];
      if (!mejor || puntaje[0] > mejor.puntaje[0] || (puntaje[0] === mejor.puntaje[0] && puntaje[1] > mejor.puntaje[1])) {
        mejor = { bloque, a, puntaje };
      }
    }
  }
  // El término puede estar sólo en un heading (el cuerpo lo indexa entero): el
  // fragmento es entonces el arranque de ese bloque, y el ancla, ese heading.
  if (!mejor) {
    const bloque = bloques.find((b) => apariciones(b.titulo, terminos, procesar).length);
    if (!bloque) return nada;
    mejor = { bloque, a: { pos: 0, largo: 0 } };
  }
  const { bloque, a } = mejor;
  const fragmento = bloque.texto ? ventana(bloque.texto, a.pos, a.largo) : null;
  const ancla = bloque.ancla;
  return {
    fragmento,
    ancla,
    urlAncla: ancla ? `${absoluta(articulo.url, origin)}#${ancla.id}` : null,
  };
}

// ─────────────────────────────────────────────────────────────────── hints

/**
 * Hints accionables para el caso de CERO resultados de verdad: ni el AND ni el
 * fallback OR devolvieron nada. Para un LLM esto vale más que cualquier
 * tolerancia de matching: le decimos qué filtro sacar y qué secciones del mapa
 * tocan sus términos.
 */
function hints(idx, q, filtros, lengua, perfil) {
  const politica = idx.eje;
  const sugerencias = [];

  // 0. ¿La query quedó vacía de términos con señal? (todo stopwords)
  if (terminosDe(q, lengua.idioma).length === 0) {
    sugerencias.push(
      'Tu query no tiene ningún término con contenido: son todas palabras vacías ' +
        '(artículos, preposiciones, "quiero", "cómo hago"…), que no se indexan. ' +
        'Dejá los sustantivos del tema (p. ej. "nota de crédito", "conciliación bancaria").',
    );
  }

  // 1. ¿Hay resultados si aflojamos cada filtro de a uno? Se cuentan con la
  //    misma recuperación que `buscar()` —raíces, perfil—, para que el número
  //    del hint sea el que el agente va a ver al sacar el filtro.
  for (const campo of camposDeFiltro(politica)) {
    if (!filtros[campo]) continue;
    const sinEse = { ...filtros, [campo]: null };
    const { crudos: otros, modo } = recuperar(lengua, q, (r) => pasaFiltros(r, sinEse, politica), perfil);
    if (otros.length === 0) continue;
    const parcial = modo === 'or-fallback' || modo === 'and-relajado' ? ' Con algunos de los términos, no todos.' : '';

    if (campo === politica.param) {
      const deDonde = [...new Set(otros.map((r) => r[politica.campo]))].sort();
      sugerencias.push(VOCABULARIO[politica.tipo].hintAflojar(filtros[campo], otros.length, deDonde) + parcial);
    } else {
      sugerencias.push(
        `Sacando el filtro \`${campo}\` (${filtros[campo].join(', ')}) hay ${otros.length} ` +
          `resultado(s).${parcial} Probá de nuevo sin ese filtro.`,
      );
    }
  }

  // 2. ¿Alguno de los términos sueltos pega en algún lado, ignorando los
  //    filtros duros? (Con los filtros puestos ya lo intentó el fallback OR de
  //    `buscar()`: si llegamos acá, ahí no había nada.)
  const porTermino = busquedaOr(lengua, q);
  const grupos = new Map();
  for (const r of porTermino.slice(0, 40)) {
    const clave = politica.hintAgrupaPorEje
      ? `${r[politica.campo] || '—'}/${r.seccion || '—'}`
      : `${r.seccion || '—'}`;
    grupos.set(clave, (grupos.get(clave) || 0) + 1);
  }
  if (grupos.size) {
    const top = [...grupos.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([donde, n]) => `${donde} (${n})`);
    sugerencias.push(
      `Con alguno de los términos sueltos (no todos) aparecen artículos en: ${top.join(', ')}, ` +
        'pero ninguno pasa tus filtros. Aflojá los filtros o cambiá los términos.',
    );
  } else {
    // Con idiomas, lo que se miró es el corpus de UN idioma: decirlo, para que
    // un idioma mal detectado no se lea como "no está documentado".
    const donde = lengua.multi ? `la documentación en "${lengua.idioma}"` : 'el corpus';
    const porque =
      lengua.elegidoPor === 'deteccion'
        ? ` Ese idioma salió de detectar el de la consulta: si no es el de la pregunta, repetí con \`idioma\`.`
        : '';
    sugerencias.push(
      `Ningún término de la query aparece en ${donde}.${porque} Probá con el vocabulario de la ` +
        'documentación, o empezá por `mapa()` para ver qué hay documentado.',
    );
  }

  // 3. Ramas del mapa relacionadas por término.
  const terminos = terminosDe(q, lengua.idioma);
  const ramas = idx.mapa
    .filter((rama) => !lengua.multi || rama.idioma == null || rama.idioma === lengua.idioma)
    .filter((rama) => {
      const texto = normalizarTermino(
        [
          rama.seccion,
          rama.categoria,
          rama.label,
          Array.isArray(rama.ejeValores) ? rama.ejeValores.join(' ') : '',
          Array.isArray(rama.modules) ? rama.modules.join(' ') : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      return terminos.some((t) => t.length > 2 && texto.includes(t));
    })
    .slice(0, 5);
  if (ramas.length) sugerencias.push('Ramas del mapa que mencionan tus términos: ver `ramasRelacionadas`.');

  return { sugerencias, ramasRelacionadas: ramas };
}

// ─────────────────────────────────────────────────────────────────── idioma

/**
 * El MiniSearch contra el que corre una búsqueda. Sin idiomas es el único, y
 * `buscar()` no cambia en nada. Con idiomas:
 *
 *   1. `idioma` pedido      -> ese (`idiomaElegidoPor: 'pedido'`), o un
 *                              soft-fail si el índice no lo tiene;
 *   2. sin pedir            -> el que detecta `detectarIdioma()` en la query
 *                              (`'deteccion'`), y si empata,
 *   3.                      -> el `default` del índice (`'default'`).
 *
 * Se anuncia siempre cuál corrió: el agente que no pasó `idioma` tiene que
 * poder ver con qué idioma se buscó antes de concluir que no hay nada.
 */
function elegirIdioma(idx, pedido, q) {
  const { idiomas } = idx;
  if (!idiomas.multi) return { ...idx.porIdioma.get(idiomas.default), multi: false };
  const quiero = normalizarIdioma(pedido);
  if (quiero) {
    const sub = idx.porIdioma.get(quiero);
    if (!sub) return { multi: true, inexistente: String(pedido) };
    return { ...sub, multi: true, elegidoPor: 'pedido' };
  }
  const detectado = q == null ? null : detectarIdioma(q, idiomas.ids);
  if (detectado) return { ...idx.porIdioma.get(detectado), multi: true, elegidoPor: 'deteccion' };
  return { ...idx.porIdioma.get(idiomas.default), multi: true, elegidoPor: 'default' };
}

/** El soft-fail de un idioma que el índice no tiene: nunca otro en su lugar. */
function idiomaInexistente(idx, pedido) {
  return {
    motivo: 'idioma-inexistente',
    idiomaPedido: pedido,
    idiomasDisponibles: idx.idiomas.ids,
    mensaje:
      `Este índice no tiene documentación en "${pedido}"; tiene ${idx.idiomas.ids.join(', ')}. ` +
      'No te devuelvo otro idioma sin que lo pidas: repetí con uno de esos.',
  };
}

/**
 * Las otras versiones del artículo, por idioma: `{ en: { slug, url } }`. Va la
 * `url` además del slug porque es lo que el agente cita: con el hit en
 * castellano y el usuario en inglés, puede darle el link en inglés sin otro
 * viaje. `{}` si el artículo no tiene traducción.
 */
function traduccionesDe(idx, articulo) {
  if (!idx.idiomas.multi || !articulo || articulo.traduccion == null) return {};
  const salida = {};
  for (const idioma of idx.traducciones.get(claveDeTraduccion(articulo))?.keys() ?? []) {
    if (idioma === articulo.idioma) continue;
    const otro = traduccionDe(idx, articulo, idioma);
    if (otro) salida[idioma] = { slug: otro.slug, url: absoluta(otro.url, idx.origin) };
  }
  return salida;
}

/**
 * La traducción de un artículo a un idioma: el artículo de ese idioma con la
 * misma clave y el mismo valor del eje. Con eje `version`, un artículo fuera
 * del eje empareja con cualquier valor (es el comodín) y, si el fuera del eje
 * es el de origen, gana la del valor `pedido` (el de `leer()`), si no la del
 * `default`, o la única que haya. `null` si no hay una sola que corresponda.
 */
function traduccionDe(idx, articulo, idioma, pedido = null) {
  if (!idx.idiomas.multi || !articulo || articulo.traduccion == null) return null;
  const grupo = idx.traducciones.get(claveDeTraduccion(articulo))?.get(idioma);
  if (!grupo?.length) return null;
  const { campo, comodin } = idx.eje;
  if (!campo) return grupo[0];
  const valor = articulo[campo] ?? null;
  const mismo = grupo.find((a) => (a[campo] ?? null) === valor);
  if (mismo) return mismo;
  if (!comodin) return null;
  if (valor != null) return grupo.find((a) => a[campo] == null) ?? null;
  const delPedido = pedido != null ? grupo.find((a) => String(a[campo]) === String(pedido)) : null;
  return (
    delPedido ??
    grupo.find((a) => String(a[campo]) === String(idx.eje.default)) ??
    (grupo.length === 1 ? grupo[0] : null)
  );
}

// ─────────────────────────────────────────────────────────────────── buscar

/**
 * Debajo de esta cobertura —la del resultado que MÁS cubre, no la del 1º—, la
 * respuesta se declara débil (`resultadosDebiles`). Elegido con los casos a
 * ciegas de los cuatro sitios, en castellano: marca 11 de sus 16 consultas sin
 * respuesta en el corpus y el 13 % de las que sí la tienen en el top 3 (con
 * 0,30 eran 8 de 16 y el 12 %). Con los golden sets sumados, 16 de 34 y el
 * 10 %; 6 de esas 34 resuelven en `and`, donde esta señal no corre. El
 * `or-fallback` solo, que era la única señal, marcaba 28 de 34 y también el
 * 76 % de las que tienen respuesta. La curva entera se midió con el banco
 * (`bench/`).
 */
export const COBERTURA_DEBIL = 0.33;

/**
 * Los términos de la query, como los procesa el MiniSearch del idioma (su
 * tokenizador, no `terminosDe`, que parte sólo por espacios), cada uno con su
 * raíz si el idioma la tiene.
 */
function terminosDeLaConsulta(q, lengua) {
  const vistos = new Map();
  for (const token of tokenizar(String(q || ''))) {
    const termino = lengua.procesar(token);
    if (termino && !vistos.has(termino)) vistos.set(termino, lengua.raiz ? lengua.raiz(token) : null);
  }
  return [...vistos].map(([termino, raiz]) => ({ termino, raiz }));
}

/**
 * La búsqueda OR de `recuperar()`: el índice normal del idioma más su campo de
 * raíces, si el idioma tiene raíz.
 */
function busquedaOr(lengua, q, filtro) {
  const opciones = { combineWith: 'OR', ...(filtro ? { filter: filtro } : {}) };
  const normal = lengua.mini.search(q, opciones);
  if (!lengua.raiz) return normal;
  const porRaiz = lengua.mini.search(q, { ...opciones, fields: [CAMPO_RAICES], processTerm: lengua.raiz, prefix: false });
  return juntarOr(normal, porRaiz);
}

/**
 * The two searches joined as MiniSearch's OR would, except for `match`: its OR
 * keeps only the second field list of a term found by both (`Object.assign`),
 * and a term in the body and in `raices` lost the body, and with it the
 * fragment. Same score: raw scores added, times the matched query terms.
 */
function juntarOr(a, b) {
  const porId = new Map(a.map((r) => [r.id, r]));
  for (const r of b) {
    const previo = porId.get(r.id);
    if (!previo) {
      porId.set(r.id, r);
      continue;
    }
    const queryTerms = [...new Set([...previo.queryTerms, ...r.queryTerms])];
    const crudo = previo.score / (previo.queryTerms.length || 1) + r.score / (r.queryTerms.length || 1);
    const match = { ...previo.match };
    for (const [termino, campos] of Object.entries(r.match)) match[termino] = [...new Set([...(match[termino] ?? []), ...campos])];
    porId.set(r.id, { ...previo, score: crudo * (queryTerms.length || 1), queryTerms, terms: Object.keys(match), match });
  }
  return [...porId.values()].sort((x, y) => y.score - x.score);
}

/**
 * La cobertura como la ve el agente, con dos decimales. En `or-fallback` el
 * artículo cubre algo pero no todo, así que no se muestra como 0 ni como 1
 * aunque el redondeo dé eso. La señal de resultados débiles compara ESTE
 * valor contra `COBERTURA_DEBIL`: lo que se ve es lo que se mide.
 */
function coberturaPublicada(cobertura) {
  if (cobertura >= 1) return 1;
  if (cobertura <= 0) return 0;
  return Math.min(0.99, Math.max(0.01, Math.round(cobertura * 100) / 100));
}

/**
 * La recuperación de `buscar()`: qué artículos, en qué orden y en qué modo.
 *
 * UNA BÚSQUEDA OR, NO UN AND Y DESPUÉS UN OR. Se busca una sola vez con OR —el
 * índice normal más el campo de raíces— y de cada resultado se mira qué
 * términos de la query cubre (por la palabra o por su raíz). Si hay artículos
 * que cubren TODOS, eso es el `and` y se devuelven sólo ellos, con el orden
 * que daba el AND de MiniSearch más lo que sume la raíz. Si no, es el relleno
 * OR del perfil.
 *
 * EN EL RELLENO, LOS TÉRMINOS NO VALEN TODOS LO MISMO. MiniSearch multiplica el
 * puntaje por la CANTIDAD de términos que el artículo cubre, así que cubrir
 * "no", "puede" y "cada" —que están en el 70-90 % del corpus— pesa lo mismo
 * que cubrir "cfdi": las páginas largas y genéricas ganan las preguntas en
 * lenguaje natural. Acá ese multiplicador pasa a ser el peso (idf) de lo que
 * cubre, contado sobre los artículos que pasan los filtros. Es la `cobertura`
 * de cada hit: la fracción del peso total de la query que el artículo cubre.
 * Con todos los términos cubiertos vale 1 y el orden no cambia.
 *
 * El rescate de tipeo va después y sólo si no hubo ningún artículo completo,
 * como antes: con el perfil que lo pide y como último recurso.
 *
 * TODO CORRE SOBRE EL IDIOMA ELEGIDO (`lengua`): su MiniSearch, su analizador,
 * su raíz y sus artículos para el idf. Sin idiomas es el único que hay.
 */
function recuperar(lengua, q, filtro, perfil) {
  const terminos = terminosDeLaConsulta(q, lengua);
  if (!terminos.length) return { crudos: [], modo: 'and', terminosAusentes: [] };

  // Una raíz puede ser de varios términos de la query (`anular anulación` →
  // `anul`): cubrirla los cubre a todos.
  const porRaiz = new Map();
  for (const t of terminos) if (t.raiz) porRaiz.set(t.raiz, [...(porRaiz.get(t.raiz) ?? []), t.termino]);
  const exactos = new Set(terminos.map((t) => t.termino));
  const resultados = busquedaOr(lengua, q, filtro);

  // Qué términos de la query cubre cada resultado. `queryTerms` trae la forma
  // buscada, que para el campo de raíces es la raíz: se traduce al término.
  const cubiertosDe = new Map();
  const df = new Map(terminos.map((t) => [t.termino, 0]));
  for (const r of resultados) {
    const cubiertos = new Set();
    for (const qt of r.queryTerms) {
      // No es `else if`: `orden` es a la vez el término exacto y la raíz de
      // `ordenar`, y cubre los dos.
      if (exactos.has(qt)) cubiertos.add(qt);
      // Pero una raíz cubre sólo si coincidió EN EL CAMPO DE RAÍCES:
      // `queryTerms` junta las dos búsquedas, y `orden` puede venir de la
      // normal por prefijo («Ordenanza»), que no dice nada de `ordeno`. El
      // campo de raíces va sin prefijo, así que su término en `match` es la
      // raíz misma.
      if (porRaiz.has(qt) && r.match[qt]?.includes(CAMPO_RAICES)) for (const t of porRaiz.get(qt)) cubiertos.add(t);
    }
    cubiertosDe.set(r, cubiertos);
    for (const t of cubiertos) df.set(t, df.get(t) + 1);
  }

  // idf de BM25 sobre los artículos DEL IDIOMA que pasan los filtros: el mismo
  // corpus contra el que se mide la cobertura.
  const N = lengua.articulos.filter(filtro).length;
  const peso = new Map([...df].map(([t, n]) => [t, Math.log(1 + (N - n + 0.5) / (n + 0.5))]));
  const pesoTotal = [...peso.values()].reduce((a, b) => a + b, 0);
  for (const r of resultados) {
    const cubiertos = cubiertosDe.get(r);
    let cubierto = 0;
    for (const t of cubiertos) cubierto += peso.get(t);
    r.cobertura = cubiertos.size === terminos.length ? 1 : cubierto / pesoTotal;
    // MiniSearch ya multiplicó por la cantidad de `queryTerms`: se deshace y
    // se multiplica por la cobertura (× cantidad de términos, para que un
    // artículo completo conserve la escala del AND).
    r.score = (r.score / (r.queryTerms.length || 1)) * r.cobertura * terminos.length;
  }
  resultados.sort((a, b) => b.score - a.score);
  const terminosAusentes = terminos.filter((t) => df.get(t.termino) === 0).map((t) => t.termino);

  const completos = resultados.filter((r) => cubiertosDe.get(r).size === terminos.length);

  // A conversational query rarely has every word in one page, and the few
  // that do usually match by chance. With few complete matches, pages missing
  // at most a third of the terms join, ranked by score (with two terms or
  // fewer, that is none). Never when a term is not in the corpus: that is a
  // typo or something we don't document. With no complete match, a profile
  // with the OR fill keeps it: it brings more and asks to verify.
  const relajar = completos.length > 0 || !perfil.rellenoOr;
  if (perfil.andRelajado && relajar && completos.length < AND_SUFICIENTE && !terminosAusentes.length) {
    const minimo = Math.ceil((terminos.length * 2) / 3);
    const parciales = resultados.filter((r) => cubiertosDe.get(r).size >= minimo);
    if (parciales.length > completos.length) return { crudos: parciales, modo: 'and-relajado', terminosAusentes };
  }

  if (completos.length) return { crudos: completos, modo: 'and', terminosAusentes };

  // Rescate de tipeo, sólo si el perfil lo pide y sólo como ÚLTIMO RECURSO.
  // El orden importa y es una decisión: va ANTES del relleno OR, porque ante un
  // error de tipeo "quisiste decir percepciones" le sirve más al lector que
  // "acá tenés todo lo que comparte alguna palabra". Prendido para TODA consulta
  // —y no sólo cuando la exacta da cero— los candidatos difusos compiten con las
  // coincidencias exactas y las empujan para abajo: eso se midió y rompía tres
  // casos del golden set.
  if (perfil.rescateDeTipeo) {
    const rescatados = lengua.mini.search(q, { combineWith: 'AND', filter: filtro, fuzzy: 0.2 });
    if (rescatados.length) return { crudos: rescatados, modo: 'rescate-de-tipeo', terminosAusentes };
  }

  // Fix #12 de oba-docs — fallback automático a OR cuando el AND da 0. La
  // query la escribe un LLM que a veces pega la frase literal del cliente
  // ("quiero suscribirme al enterprise"): exigir que UN artículo contenga
  // TODOS los términos convierte eso en cero resultados, y devolver solo
  // hints obliga a un segundo roundtrip para llegar a la página que ya estaba
  // en el corpus. Preferimos devolver los artículos que cubren más peso de la
  // query, rankeados, y decirle en la respuesta que verifique pertinencia.
  if (perfil.rellenoOr && resultados.length) return { crudos: resultados, modo: 'or-fallback', terminosAusentes };

  return { crudos: [], modo: 'and', terminosAusentes };
}

// Complete matches from which the relaxed AND is not tried.
const AND_SUFICIENTE = 3;

// Puntaje de un artículo de otro país cuando la búsqueda prefiere uno (medido
// con el banco contra 0,3 y 0,7).
const FACTOR_OTRO_PAIS = 0.5;

// Un término nombra un país si está en al menos la mitad de los artículos del
// país y si al menos la mitad de los artículos que lo tienen son de ese país:
// separa «chile» o «sii» de «factura», que también está en todos los demás.
const PAIS_COBERTURA_MINIMA = 0.5;
const PAIS_PROPORCION_MINIMA = 0.5;
const PAIS_ARTICULOS_MINIMOS = 3;

/** Artículos por país, contados por slug: el mismo artículo en dos versiones es uno. */
function articulosPorPais(articulos) {
  const vistos = new Set();
  const porPais = new Map();
  for (const a of articulos) {
    if (vistos.has(a.slug)) continue;
    vistos.add(a.slug);
    for (const p of a.paises ?? []) porPais.set(String(p), (porPais.get(String(p)) ?? 0) + 1);
  }
  return porPais;
}

// El rescate de tipeo de `recuperar()`: la misma tolerancia para reconocer una
// marca local mal escrita («Abitap»).
const PAIS_FUZZY_TIPEO = 0.2;

// Donde una página dice de qué trata. La exclusividad sólo mira acá: en el
// cuerpo, y también en los headings y la descripción, cientos de palabras
// comunes («realice», «instancia») caen por azar sólo en páginas de un país
// (medido en oba-docs).
const CAMPOS_CORTOS = ['title', 'keywords'];

// Y sólo para términos raros: una marca o un concepto local está en pocas
// páginas del sitio («abitab» 7, «timbraje» 4 de 626 en oba-docs), una palabra
// común en muchas («red» 16, «casa» 17, «marca» 163).
const PAIS_RAREZA_MAXIMA = 0.015;

// Las flexiones de género y número con que se prueba la raíz de un término.
const FORMAS_DE_LA_RAIZ = ['o', 'a', 'os', 'as'];

/** Los resultados de un término contados por slug: por país, sólo de un país y con algún país. */
function contarPorPais(resultados) {
  const slugs = new Set();
  const delPais = new Map();
  const soloDe = new Map();
  let conPais = 0;
  for (const r of resultados) {
    if (slugs.has(r.slug)) continue;
    slugs.add(r.slug);
    const propios = (r.paises ?? []).map(String);
    if (propios.length) conPais += 1;
    for (const p of propios) delPais.set(p, (delPais.get(p) ?? 0) + 1);
    if (propios.length === 1) soloDe.set(propios[0], (soloDe.get(propios[0]) ?? 0) + 1);
  }
  return { total: slugs.size, delPais, soloDe, conPais };
}

/**
 * Cobertura: el término está en buena parte de los artículos del país y la
 * mayoría de los que lo tienen son de ese país («chile», «sii»).
 */
function paisesPorCobertura(resultados, porPais) {
  const { total, delPais } = contarPorPais(resultados);
  return [...delPais]
    .filter(([pais, n]) => n >= PAIS_ARTICULOS_MINIMOS && n / porPais.get(pais) >= PAIS_COBERTURA_MINIMA && n / total >= PAIS_PROPORCION_MINIMA)
    .map(([pais]) => pais);
}

/**
 * Exclusividad, sobre los campos cortos: entre los artículos de algún país que
 * lo tienen, todos son de uno solo, aunque sean pocos (una marca o un concepto
 * local: «abitab», «boleta»). Las páginas universales no cuentan para «todos»
 * —una que lista las pasarelas de todos los países no hace universal a
 * «abitab»—, pero sí para la proporción: al menos la mitad de los artículos con
 * el término tienen que ser de algún país.
 */
function paisesPorExclusividad(resultados, completos, slugsDelSitio) {
  if (contarPorPais(completos).total / slugsDelSitio > PAIS_RAREZA_MAXIMA) return [];
  const { total, soloDe, conPais } = contarPorPais(resultados);
  if (!conPais || conPais / total < PAIS_PROPORCION_MINIMA) return [];
  return [...soloDe].filter(([, n]) => n === conPais).map(([pais]) => pais);
}

/** Los países que nombra un término buscado con `opciones`, y si está en algún artículo. */
function paisesDelTermino(lengua, token, opciones) {
  const completos = lengua.mini.search(token, opciones);
  const cortos = lengua.mini.search(token, { ...opciones, fields: CAMPOS_CORTOS });
  const paises = new Set([...paisesPorCobertura(completos, lengua.porPais), ...paisesPorExclusividad(cortos, completos, lengua.slugs)]);
  return { paises: [...paises], esta: completos.length > 0 };
}

/**
 * Los países que nombra la consulta, según el corpus. Cada término se prueba
 * exacto; si así no nombra ninguno, por las otras formas de su raíz (`raizDe`
 * más -o, -a, -os, -as: «chileno» llega a «chilena», «uruguayo» a «uruguaya»),
 * y si no está en ningún artículo, con la tolerancia del rescate de tipeo.
 * Las formas hermanas se buscan exactas y no en el campo `raices`: ese campo es
 * de campos cortos, y ahí no se puede medir si el término es raro (`casa` y
 * `instancia` nombraban Uruguay).
 */
function paisesDeLaConsulta(lengua, q) {
  const nombrados = new Set();
  const raiz = FLEXION[lengua.idioma]?.raiz;
  const exacto = { prefix: false, fuzzy: false };
  for (const token of new Set(tokenizar(String(q || '')))) {
    if (!lengua.procesar(token)) continue;
    const delToken = paisesDelTermino(lengua, token, exacto);
    let { paises } = delToken;
    if (!paises.length && raiz) {
      const base = raiz(normalizarTermino(token));
      for (const hermana of FORMAS_DE_LA_RAIZ.map((f) => base + f)) {
        if (hermana !== normalizarTermino(token)) paises.push(...paisesDelTermino(lengua, hermana, exacto).paises);
      }
    }
    if (!paises.length && !delToken.esta) {
      ({ paises } = paisesDelTermino(lengua, token, { prefix: false, fuzzy: PAIS_FUZZY_TIPEO }));
    }
    for (const pais of paises) nombrados.add(pais);
  }
  return [...nombrados].sort();
}

/**
 * Sin filtro de país, los artículos de otro país bajan: los del país que nombra
 * la consulta o, si no nombra ninguno, los del país por defecto del sitio. Las
 * páginas universales (sin `paises`) no se tocan. Sin país por defecto, o con
 * `paises` en los filtros, no hace nada.
 */
function preferirPais(crudos, lengua, q, filtros, politica) {
  if (!politica.paisPorDefecto || filtros.paises) return null;
  const nombrados = paisesDeLaConsulta(lengua, q);
  const aplicados = nombrados.length ? nombrados : [politica.paisPorDefecto];
  for (const r of crudos) {
    const propios = r.paises ?? [];
    if (propios.length && !propios.some((p) => aplicados.includes(String(p)))) r.score *= FACTOR_OTRO_PAIS;
  }
  crudos.sort((a, b) => b.score - a.score);
  const lista = aplicados.join(', ');
  const otros = politica.paisesDeclarados.filter((p) => !aplicados.includes(p));
  const mensajePais = nombrados.length
    ? `No pasaste \`paises\`: prioricé ${lista} porque la consulta ${nombrados.length > 1 ? 'los nombra' : 'lo nombra'}. `
    : `No pasaste \`paises\` y la consulta no nombra un país: asumí ${lista}, el país por defecto del sitio. `;
  return {
    paisesAplicados: aplicados,
    paisElegidoPor: nombrados.length ? 'consulta' : 'defecto',
    mensajePais:
      mensajePais +
      'Los artículos de otros países bajan en el orden, pero no se excluyen. ' +
      (otros.length
        ? `Si la localización de Odoo del usuario es otra (${enumerar(otros)}), repetí con \`paises\`; si no la sabés, dejalo así. `
        : '') +
      'Decile qué país usaste.',
  };
}

/** `l10n_ar → AR, l10n_cl → CL…`: el módulo de localización de Odoo que fija cada código. */
function mapeoL10n(paises) {
  return paises.map((p) => `l10n_${p.toLowerCase()} → ${p}`).join(', ');
}

/** «CL o UY»: los países del vocabulario que no se aplicaron. */
function enumerar(lista) {
  return lista.length > 1 ? `${lista.slice(0, -1).join(', ')} o ${lista.at(-1)}` : lista.join('');
}

/**
 * Los valores del eje pedidos que el índice no tiene. Sin eje, o sin pedido,
 * ninguno. Un valor así no es un filtro que da cero: es una versión (o un
 * project) que no está documentada, y el agente lo tiene que decir.
 */
function valoresSinDocu(idx, pedidos) {
  if (!idx.eje.campo || !pedidos?.length) return [];
  const hay = new Set(idx.valoresDeEje.map(String));
  return pedidos.map(String).filter((v) => !hay.has(v));
}

/**
 * `paises` contra el vocabulario del corpus. Un código que el corpus no tiene
 * («ES» por «español») excluía todo sin avisar. Los códigos van en mayúsculas,
 * como los declara el corpus: «uy» es UY.
 */
function revisarPaises(politica, pedidos) {
  if (!pedidos?.length || !politica.paisesDeclarados?.length) return { aplicar: pedidos, faltan: [] };
  const hay = new Set(politica.paisesDeclarados);
  const normalizados = [
    ...new Set(pedidos.flatMap((p) => String(p).split(/[,\s]+/)).map((p) => p.trim().toUpperCase()).filter(Boolean)),
  ];
  return { aplicar: normalizados.filter((p) => hay.has(p)), faltan: normalizados.filter((p) => !hay.has(p)) };
}

function queEsPaises(disponibles) {
  return (
    `\`paises\` es la localización de Odoo de la base (${mapeoL10n(disponibles)}), no la sede de la ` +
    'empresa ni el idioma.'
  );
}

/** Ningún país pedido está: la búsqueda sigue y solo pasan las páginas sin país. */
function mensajeSinPais(faltan, disponibles) {
  return (
    `No hay documentación específica para ${faltan.join(', ')}: solo para ${disponibles.join(', ')}. ` +
    `${queEsPaises(disponibles)} Si el Odoo del usuario es de ` +
    `${faltan.length > 1 ? 'esos países' : 'ese país'}, decile que lo propio de su país no ` +
    'está documentado: los resultados de esta búsqueda son solo páginas sin país, que aplican ' +
    'igual. Si no sabés su localización, repetí sin `paises`.'
  );
}

function sinValorDelEje(idx, faltan) {
  const politica = idx.eje;
  const voc = VOCABULARIO[politica.tipo];
  return {
    motivo: 'valor-del-eje-sin-docu',
    [voc.pedido]: faltan.length === 1 ? faltan[0] : faltan,
    [voc.disponibles]: idx.valoresDeEje,
    mensaje: voc.sinValor(faltan, idx.valoresDeEje),
  };
}

function buscarEn(idx, { q, page = 1, perfil = PERFIL.agente, idioma, ...resto } = {}) {
  // Sin `q` (una ruta HTTP que no la valida) es una consulta vacía, no un
  // error: MiniSearch tira con `search(undefined)`.
  const consulta = q == null ? '' : String(q);
  const politica = idx.eje;
  const filtros = normalizarFiltros(resto, politica);
  const pagina = Math.max(1, Math.floor(Number(page) || 1));
  // Sin idiomas, `lengua.mini` es el único MiniSearch y lo de abajo es lo de siempre.
  const elegida = elegirIdioma(idx, idioma, consulta);
  if (elegida.inexistente) {
    return {
      buildId: idx.buildId, audiencia: idx.audiencia, q, filtros, modo: 'and', total: 0,
      page: pagina, paginas: 1, hayMas: false, resultados: [], ...idiomaInexistente(idx, elegida.inexistente),
    };
  }

  // El país se revisa acá y se avisa después de la versión: una versión sin
  // docu es el aviso más caro y corta la búsqueda.
  const paises = revisarPaises(politica, filtros.paises);
  // Vacío después de normalizar (" ", ",") es no haberlo pasado: vuelve el país por defecto.
  if (paises.aplicar) {
    filtros.paises = paises.aplicar.length ? paises.aplicar : paises.faltan.length ? paises.faltan : null;
  }
  const disponiblesPais = politica.paisesDeclarados;

  // Con un valor del eje que el índice no tiene, los hints de cero resultados
  // decían «sacando el filtro hay N»: el agente lo sacaba y citaba la 19 a
  // quien preguntó por la 17.
  const faltan = valoresSinDocu(idx, filtros[politica.param]);
  if (faltan.length && faltan.length === filtros[politica.param].length) {
    return {
      buildId: idx.buildId, audiencia: idx.audiencia, q, filtros, modo: 'and', total: 0,
      page: pagina, paginas: 1, hayMas: false, resultados: [], ...sinValorDelEje(idx, faltan),
      ...(paises.faltan.length
        ? {
            paisesPedidos: paises.faltan,
            paisesDisponibles: disponiblesPais,
            mensajePais:
              `Además, no hay documentación para ${paises.faltan.join(', ')}: solo para ` +
              `${disponiblesPais.join(', ')}. ${queEsPaises(disponiblesPais)}`,
          }
        : {}),
    };
  }

  // Los filtros duros (eje / seccion / dominio) son AND en los dos modos:
  // el fallback afloja la CONJUNCIÓN DE TÉRMINOS, nunca la metadata.
  const filtro = (r) => pasaFiltros(r, filtros, politica);

  let lengua = elegida;
  let { crudos, modo, terminosAusentes } = recuperar(lengua, consulta, filtro, perfil);

  // La detección es por palabras vacías y se puede equivocar ("ve a
  // configuración"). Si el idioma detectado no da nada y el `default` sí, se
  // usa el `default` y se dice: cero resultados con el idioma equivocado es
  // peor que los del default anunciados.
  if (!crudos.length && lengua.elegidoPor === 'deteccion' && lengua.idioma !== idx.idiomas.default) {
    const porDefecto = { ...idx.porIdioma.get(idx.idiomas.default), multi: true, elegidoPor: 'default-tras-deteccion', detectado: lengua.idioma };
    const otra = recuperar(porDefecto, consulta, filtro, perfil);
    if (otra.crudos.length) ({ crudos, modo, terminosAusentes } = otra), (lengua = porDefecto);
  }

  const pais = preferirPais(crudos, lengua, consulta, filtros, politica);

  const total = crudos.length;
  const paginas = Math.max(1, Math.ceil(total / PAGINA_BUSCAR));
  const desde = (pagina - 1) * PAGINA_BUSCAR;
  // `fragmento`/`ancla`/`urlAncla` se calculan acá y no en `hitDe` por el
  // costo: recorren el cuerpo, y sólo se paga para los hits de esta página.
  const conCuerpo = idx.build.conCuerpo === true;
  const hits = crudos
    .slice(desde, desde + PAGINA_BUSCAR)
    .map((r) => ({ ...hitDe(r, politica, idx.origin), ...fragmentoDe(r, idx.porId.get(r.id), conCuerpo, lengua.procesar, idx.origin) }));
  if (perfil.resaltado) hits.forEach((hit, i) => (hit.resaltar = resaltarDe(crudos[desde + i], lengua.idioma)));
  if (lengua.multi) {
    hits.forEach((hit, i) => {
      hit.idioma = lengua.idioma;
      hit.traducciones = traduccionesDe(idx, idx.porId.get(crudos[desde + i].id));
    });
  }

  const base = {
    buildId: idx.buildId,
    audiencia: idx.audiencia,
    q,
    filtros,
    // Qué capacidades tenía esta búsqueda. Reemplaza al viejo `fuzzy: FUZZY`,
    // que era un booleano global: con perfiles, el dato útil es cuál corrió.
    perfil: { ...perfil },
    // `and` = cada resultado contiene TODOS los términos (la palabra o su
    // raíz). `or-fallback` = ninguno los contiene todos y estos matchean
    // ALGUNOS (ver `nota` y la `cobertura` de cada hit). `and-relajado`: los
    // completos más los que tienen dos tercios de los términos (el agente,
    // sólo si hubo algún completo).
    modo,
    total,
    page: pagina,
    paginas,
    hayMas: desde + hits.length < total,
    resultados: hits,
  };
  if (pais) Object.assign(base, pais);
  if (faltan.length) base.mensajeEje = sinValorDelEje(idx, faltan).mensaje;
  if (paises.faltan.length) {
    base.paisesPedidos = paises.faltan;
    base.paisesDisponibles = disponiblesPais;
    if (paises.aplicar.length) {
      base.mensajePais = `No hay documentación para ${paises.faltan.join(', ')}: busqué solo con ${paises.aplicar.join(', ')}.`;
    } else {
      base.motivo = 'pais-sin-docu';
      base.mensaje = mensajeSinPais(paises.faltan, disponiblesPais);
    }
  }
  if (lengua.multi) {
    base.idioma = lengua.idioma;
    base.idiomaElegidoPor = lengua.elegidoPor;
    if (lengua.detectado) {
      base.idiomaDetectado = lengua.detectado;
      base.mensajeIdioma =
        `La consulta parecía en "${lengua.detectado}", pero en ese idioma no hay resultados: ` +
        `te devuelvo los de "${lengua.idioma}", el idioma por defecto. Si te preguntaron en ` +
        `"${lengua.detectado}", repetí con \`idioma: "${lengua.detectado}"\` y otros términos.`;
    }
  }

  if (total === 0) return { ...base, ...hints(idx, consulta, filtros, lengua, perfil) };

  // De adhoc-docs, generalizado a los dos ejes: búsqueda sin filtro del eje
  // que trae resultados de varios valores — el agente se tiene que enterar
  // ANTES de redactar, no después. Mezclar en una misma respuesta la docu de
  // `oba` y la de `odumbo` (o la de la 18 y la 19) sin atribuir es el error
  // caro de este eje.
  if (politica.avisoMezcla && !filtros[politica.param]) {
    const presentes = [...new Set(hits.map((h) => h[politica.param]))].filter(Boolean).sort();
    if (presentes.length > 1) base.aviso = VOCABULARIO[politica.tipo].mezcla(presentes);
  }

  // El mismo aviso, para la otra dimensión. Mezclar el manual con las novedades
  // de versión sin atribuir es el error caro de un corpus con doc sets: el
  // agente lee una nota de cambio y la cita como el procedimiento vigente. Se
  // acumula al del eje en vez de pisarlo — los dos avisos son ciertos a la vez.
  if (politica.avisoMezclaDocSet && !filtros.docSet) {
    const presentes = [...new Set(hits.map((h) => h.docSet))].filter(Boolean).sort();
    if (presentes.length > 1) {
      const etiquetas = presentes
        .map((id) => politica.docSetsDeclarados.find((d) => d.id === id)?.label ?? id)
        .map((l) => `«${l}»`)
        .join(' y ');
      const aviso =
        `Estos resultados mezclan ${etiquetas}. Son documentaciones distintas: una dice cómo ` +
        'se hace algo hoy y la otra qué cambió respecto de la versión anterior. Atribuí cada ' +
        'resultado antes de citarlo, o filtrá con `docSet`.';
      base.aviso = base.aviso ? `${base.aviso} ${aviso}` : aviso;
    }
  }

  if (modo === 'or-fallback') {
    // Qué términos no aparecen en NINGÚN artículo que pase los filtros. Para el
    // agente es el dato más útil del relleno: "cfdi no está en el corpus" dice
    // más que cualquier puntaje.
    if (terminosAusentes.length) base.terminosAusentes = terminosAusentes;
    // La señal de "no hay nada bueno": ningún resultado cubre lo central de la
    // query. El `or-fallback` solo no la da —cae ahí la mayoría de las
    // preguntas en lenguaje natural, tengan respuesta o no—; la cobertura sí
    // separa (ver `COBERTURA_DEBIL`). Se mira la cobertura MÁXIMA de todos los
    // resultados, no la del 1º: el orden es puntaje × cobertura y el 1º puede
    // cubrir poco con el que cubre más en el 2º puesto. Y de todos, no de la
    // página: la señal es de la consulta, no cambia al pedir la página 2.
    let mejor = 0;
    for (const r of crudos) mejor = Math.max(mejor, coberturaPublicada(r.cobertura));
    if (mejor < COBERTURA_DEBIL) {
      const ausentes = terminosAusentes.length
        ? ` Estos términos no aparecen en ningún artículo que pase los filtros: ${terminosAusentes.map((t) => `«${t}»`).join(', ')}.`
        : '';
      return {
        ...base,
        resultadosDebiles: true,
        nota:
          'Ningún artículo cubre lo central de la consulta: el que más cubre llega al ' +
          `${Math.round(mejor * 100)} % del peso de sus términos (un término pesa más cuanto ` +
          `menos artículos lo tienen).${ausentes} Puede que la ` +
          'documentación no trate esto, o que lo diga con otras palabras: antes de citar alguno de estos resultados verificá que ' +
          'responda la pregunta; si ninguno la responde, probá aflojando los filtros o con otros ' +
          'términos, y si tampoco aparece, contestá que la documentación no lo cubre. Los filtros ' +
          'por metadata siguen siendo exactos y duros.',
      };
    }
    return {
      ...base,
      nota:
        'Ningún artículo contiene TODOS los términos de la query, así que se combinaron ' +
        'con OR: estos son los que matchean más términos, rankeados. Verificá pertinencia ' +
        'antes de citar — el primero puede no responder la pregunta. Los filtros por ' +
        'metadata siguen siendo exactos y duros.',
    };
  }

  // Fix de la 75201 — la ÚNICA señal de pobreza que se midió y separa algo.
  // Con un solo candidato no hay vecinos con los que comparar: el artículo
  // puede ser la respuesta, o puede ser el único que menciona esas palabras al
  // pasar. El motor no sabe cuál de las dos, y lo dice.
  //
  // «UN SOLO CANDIDATO» NO ES «UN SOLO ARTÍCULO DEL CORPUS», y la nota no lo
  // dice al revés a propósito. `total` sale de una búsqueda YA FILTRADA por
  // eje, sección y dominio, y la tool pide filtrar por eje siempre: el caso
  // normal es que el corpus tenga varios y el filtro deje uno. Prometer "el
  // corpus tiene uno" ahí es darle al agente una premisa falsa justo antes de
  // pedirle que conteste "no está documentado" — cuando la respuesta correcta
  // muchas veces es "está, en otra versión".
  //
  // LO QUE CUESTA: el 1,5% de las respuestas CORRECTAS cae acá (7 de 480
  // medidas sobre el corpus de oba-docs). Es el precio de declararlo, y es
  // barato porque la nota no esconde el resultado: sigue viniendo.
  //
  // LO QUE NO SE PUEDE, para que nadie lo reintente: no hay umbral que
  // detecte el match confiado y equivocado con 2+ resultados. Se midieron el
  // `score` crudo, la BRECHA entre el 1º y el 2º y la COBERTURA de los
  // términos en el título; las tres se superponen con las respuestas
  // correctas (la brecha suprime el 20,5% de las buenas en su corte más
  // bajo). Está medido en `scripts/golden/consultas.json` de oba-docs. La
  // razón es de fondo: las tres se calculan del match de palabras, y si el
  // artículo responde la pregunta es una cuestión de significado.
  //
  // POR QUÉ NO EN `or-fallback` Y SÍ EN `rescate-de-tipeo`: el primero ya trae
  // su propia nota. El segundo es evidencia MÁS débil que el `and` —la exacta
  // dio cero y esto es un rescate difuso—, así que un único candidato ahí
  // merece la misma advertencia, aunque el 1,5% se haya medido en `and`.
  //
  // Y ES UNA CAPACIDAD DEL PERFIL, no un `if` sobre el modo: este caso lo
  // alcanzan los dos llamadores, y la nota es prosa imperativa para un lector
  // que la lee. Al sitio no le sirve, y no la recibe.
  if (perfil.notaDePobreza && modo !== 'or-fallback' && total === 1) {
    return {
      ...base,
      nota:
        'De los artículos que pasan los filtros de esta búsqueda, sólo UNO contiene todos los ' +
        'términos. Con un único candidato no hay con qué compararlo: puede ser la respuesta, o ' +
        'puede ser el único que menciona esas palabras al pasar. Verificá contra su ' +
        '`description` y sus `headings` que responda la pregunta. Si no la responde, antes de ' +
        'contestar que la documentación no lo cubre probá aflojando los filtros o con otros ' +
        'términos — que acá quede uno no significa que el corpus tenga uno, y la respuesta ' +
        'puede estar bajo otro valor del filtro.',
    };
  }

  return base;
}

// ───────────────────────────────────────────────────────────────────── leer

/** Dice sobre bigramas: barato y suficiente para "¿quisiste decir?". */
function similitud(a, b) {
  const bigramas = (s) => {
    const n = normalizarTermino(s).replace(/[^a-z0-9]+/g, ' ');
    const out = new Set();
    for (let i = 0; i < n.length - 1; i++) out.add(n.slice(i, i + 2));
    return out;
  };
  const A = bigramas(a);
  const B = bigramas(b);
  if (!A.size || !B.size) return 0;
  let comunes = 0;
  for (const g of A) if (B.has(g)) comunes++;
  return (2 * comunes) / (A.size + B.size);
}

/** Ficha corta de un candidato, para las sugerencias. */
function fichaDe(articulo, idx) {
  const politica = idx.eje;
  const ficha = { slug: articulo.slug, title: articulo.title, url: absoluta(articulo.url, idx.origin) };
  if (politica.campo) ficha[politica.param] = articulo[politica.campo];
  if (articulo.idioma != null && idx.idiomas.multi) ficha.idioma = articulo.idioma;
  return ficha;
}

/**
 * La desambiguación del eje de `leer()` sobre los candidatos de un slug (ver
 * la política arriba): `{ articulo, elegidoPor }`, o `{ salida }` con el
 * soft-fail. La usa también la elección de idioma, para no elegir un idioma
 * en el que el eje no se resuelve.
 */
function resolverEje(idx, slug, candidatos, pedido) {
  const politica = idx.eje;
  const { campo, param } = politica;
  const voc = campo ? VOCABULARIO[politica.tipo] : null;
  let articulo = null;
  let elegidoPor = null;

  if (campo && pedido != null) {
    // Fix #12 de oba-docs (mismo criterio que `pasaFiltros`): un artículo
    // fuera del eje (`eje: null`) es la respuesta correcta para cualquier
    // valor pedido. Sin esto, el flujo buscar() → leer() se rompía justo
    // para las páginas que ahora sí aparecen en los resultados: el hit venía
    // con `version: null` y el agente, que arrastra la versión de la
    // conversación, recibía un "no existe para esa versión".
    articulo =
      candidatos.find((a) => String(a[campo]) === String(pedido)) ||
      (politica.comodin ? candidatos.find((a) => a[campo] == null) : null) ||
      null;
    if (!articulo) {
      return {
        salida: {
          encontrado: false,
          motivo: 'slug-fuera-del-valor-pedido',
          slugPedido: slug,
          [voc.pedido]: String(pedido),
          mensaje: voc.noCoincide(slug, pedido),
          [voc.disponibles]: candidatos.map((a) => a[campo]),
          sugerencias: candidatos.map((a) => fichaDe(a, idx)),
          siguientePaso: `leer({ slug: "${slug}", ${param}: "${candidatos[0][campo]}" })`,
        },
      };
    }
  } else if (campo) {
    // 3a / 3b: un solo candidato, o uno fuera del eje (que aplica a todos los
    // valores y por lo tanto no es ambiguo).
    // Se llamaba `fueraDelEje`, igual que el campo de config que ya no existe.
    // Nunca fue eso: es el artículo que el COMODÍN del motor devuelve, y el
    // comodín es una capacidad del eje `version`, no algo que se declare.
    const bajoElComodin = politica.comodin ? candidatos.find((a) => a[campo] == null) : null;
    if (candidatos.length === 1) {
      articulo = candidatos[0];
    } else if (bajoElComodin) {
      articulo = bajoElComodin;
      elegidoPor = 'fuera-del-eje';
    } else if (politica.sinValor === 'default') {
      // 3c: manda el `default` del config, no el orden de inserción del
      // índice — que un reordenamiento silencioso de docs.config.json
      // volvería "la más vieja" sin que nadie lo note. Y se ANUNCIA: si la
      // plataforma se permite elegir, tiene que decir que eligió.
      articulo = candidatos.find((a) => String(a[campo]) === String(politica.default)) || null;
      if (articulo) elegidoPor = 'default';
    }
    if (!articulo) {
      // 3d: ambigüedad estructurada. Nunca `candidatos[0]`.
      const valores = candidatos.map((a) => a[campo]);
      return {
        salida: {
          encontrado: false,
          motivo: 'ambiguo-en-eje',
          slugPedido: slug,
          mensaje: voc.ambiguo(slug, candidatos.length, valores),
          [voc.disponibles]: valores,
          sugerencias: candidatos.map((a) => fichaDe(a, idx)),
          siguientePaso: `leer({ slug: "${slug}", ${param}: "${candidatos[0][campo]}" })`,
        },
      };
    }
  } else {
    // Sin eje los slugs son únicos: hay un solo candidato por definición.
    articulo = candidatos[0];
  }

  return { articulo, elegidoPor };
}

/**
 * `leer()` — la política de desambiguación es UNA (diseno-eje.md §3):
 *
 *   1. cero candidatos           -> soft-fail `slug-inexistente` + sugerencias
 *   2. valor del eje pedido      -> match exacto || match fuera del eje
 *                                   || soft-fail `slug-fuera-del-valor-pedido`
 *   3. sin valor pedido:
 *      3a. un candidato          -> ese
 *      3b. hay uno fuera del eje -> ese (aplica a todos los valores)
 *      3c. `eje.default`         -> el del default, y se ANUNCIA (`elegidoPor`)
 *      3d. resto                 -> `encontrado: false`, `ambiguo-en-eje`
 *
 * `leer()` sólo elige cuando el config declaró a quién elegir, y cuando elige
 * lo dice. El fallback `candidatos[0]` —"el orden de inserción del índice",
 * exactamente lo que el comentario de oba-docs decía que había que evitar—
 * desaparece.
 */
function leerEn(idx, { slug, page = 1, idioma, ancla, ...resto } = {}) {
  const politica = idx.eje;
  const { campo, param } = politica;
  const voc = campo ? VOCABULARIO[politica.tipo] : null;
  const pedido = param ? resto[param] : null;
  const pagina = Math.max(1, Math.floor(Number(page) || 1));
  let candidatos = idx.porSlug.get(slug) || [];

  const cabecera = { buildId: idx.buildId, audiencia: idx.audiencia };

  // Con idiomas, un idioma que el índice no tiene se rechaza antes de mirar el
  // slug: "no hay nada en pt" es la respuesta, no "ese slug no existe".
  const quiero = idx.idiomas.multi ? normalizarIdioma(idioma) : null;
  if (quiero && !idx.porIdioma.has(quiero)) {
    return { ...cabecera, encontrado: false, slugPedido: slug, ...idiomaInexistente(idx, String(idioma)) };
  }

  // Un valor del eje sin docu se dice antes de mirar el slug, por lo mismo que
  // el idioma: el comodín devolvería un artículo cross como si fuera de la 17.
  const faltan = pedido != null ? valoresSinDocu(idx, [pedido]) : [];
  if (faltan.length) return { ...cabecera, encontrado: false, slugPedido: slug, ...sinValorDelEje(idx, faltan) };

  // El idioma deja los candidatos de uno solo; sin `idioma` pedido, elige uno
  // en el que el EJE se resuelva (ver `resolverIdiomaEnLeer`). De ahí para
  // abajo la desambiguación del eje es la de siempre.
  const deIdioma = idx.idiomas.multi
    ? resolverIdiomaEnLeer(idx, slug, quiero, candidatos, pedido, (propios) => resolverEje(idx, slug, propios, pedido))
    : null;
  if (deIdioma?.salida) return { ...cabecera, ...deIdioma.salida };
  if (deIdioma) candidatos = deIdioma.candidatos;

  // Soft-fail: nunca un error seco. Un deploy que renombra un slug a mitad
  // de conversación no puede producir un falso "el artículo fue borrado".
  if (candidatos.length === 0) {
    // Con `idioma` pedido, las sugerencias son de ese idioma: un slug en
    // inglés no le sirve a quien pidió el castellano.
    const universo = quiero ? idx.articulos.filter((a) => a.idioma === quiero) : idx.articulos;
    const parecidos = universo
      .map((a) => ({
        ...fichaDe(a, idx),
        parecido: Math.max(similitud(slug, a.slug), similitud(slug, a.title || '')),
      }))
      .sort((a, b) => b.parecido - a.parecido)
      .slice(0, 5)
      .map(({ parecido, ...resto2 }) => ({ ...resto2, parecido: Math.round(parecido * 100) / 100 }));

    return {
      ...cabecera,
      encontrado: false,
      motivo: 'slug-inexistente',
      slugPedido: slug,
      mensaje:
        `No hay ningún artículo con el slug "${slug}" en el índice ${idx.buildId}. ` +
        'Esto NO significa que el artículo fue borrado: lo más probable es que el slug ' +
        'haya cambiado o esté mal escrito. Re-ejecutá `buscar()` con los términos del ' +
        'tema, o probá uno de los slugs sugeridos.',
      sugerencias: parecidos,
      siguientePaso: 'buscar({ q: "<términos del tema>" })',
    };
  }

  const eje = resolverEje(idx, slug, candidatos, pedido);
  if (eje.salida) return { ...cabecera, ...eje.salida };
  const { articulo, elegidoPor } = eje;

  // Lo que acompaña a cualquier respuesta sobre este artículo, encontrada o
  // no la sección: el eje, los campos de dominio y el idioma.
  const contexto = {};
  const mensajes = [];
  if (campo) {
    contexto[param] = articulo[campo];
    contexto[`${param}Label`] = idx.labelDeEje(articulo[campo]);
    // El mismo slug en otros valores del eje. Con eje `project` NO son "otras
    // versiones de lo mismo": son documentos distintos que casualmente
    // comparten nombre de archivo. La semántica la da `eje.tipo`, que viaja en
    // la cabecera del índice, así que el NOMBRE del campo es uno solo.
    contexto.otrosDelEje = candidatos
      .filter((a) => a !== articulo)
      .map((a) => ({ valor: a[campo], url: absoluta(a.url, idx.origin) }));
    if (elegidoPor) {
      contexto.elegidoPor = elegidoPor;
      if (elegidoPor === 'default') mensajes.push(voc.elegido(articulo[campo]));
    }
  }
  for (const dominio of politica.camposDominio) {
    contexto[dominio] = articulo[dominio] ?? (dominio === 'modules' ? [] : null);
  }
  if (deIdioma) {
    contexto.idioma = articulo.idioma;
    contexto.traducciones = traduccionesDe(idx, articulo);
    if (deIdioma.elegidoPor) contexto.idiomaElegidoPor = deIdioma.elegidoPor;
    if (deIdioma.mensaje) contexto.mensajeIdioma = deIdioma.mensaje;
  }

  const conAncla = ancla != null && String(ancla).trim() !== '';
  const seccionPedida = conAncla ? seccionDeAncla(articulo, ancla) : null;
  if (conAncla && !seccionPedida) {
    const otros = [
      ...(campo && articulo[campo] != null ? [`${param}: "${articulo[campo]}"`] : []),
      ...(deIdioma && articulo.idioma ? [`idioma: "${articulo.idioma}"`] : []),
    ];
    return {
      ...cabecera,
      encontrado: false,
      motivo: 'ancla-inexistente',
      slug: articulo.slug,
      title: articulo.title,
      url: absoluta(articulo.url, idx.origin),
      anclaPedida: String(ancla),
      ...contexto,
      mensaje: [
        ...mensajes,
        `El artículo "${articulo.slug}" no tiene un heading con el ancla "${idDeAncla(ancla)}". Las que tiene ` +
          'van en `anclas`: repetí `leer()` con una de esas, o sin `ancla` para el artículo entero.',
      ].join(' '),
      anclas: (articulo.headings || []).filter((h) => h.level >= 2),
      siguientePaso: `leer({ slug: "${articulo.slug}"${otros.map((o) => `, ${o}`).join('')} })`,
    };
  }

  const body = seccionPedida?.texto ?? articulo.body ?? '';
  const paginas = Math.max(1, Math.ceil(body.length / PAGINA_LEER));
  const desde = (pagina - 1) * PAGINA_LEER;
  const trozo = body.slice(desde, desde + PAGINA_LEER);

  const salida = {
    ...cabecera,
    encontrado: true,
    slug: articulo.slug,
    title: articulo.title,
    description: articulo.description,
    seccion: articulo.seccion,
    keywords: articulo.keywords || [],
    url: absoluta(articulo.url, idx.origin),
    headings: articulo.headings || [],
    page: pagina,
    paginas,
    hayMas: desde + trozo.length < body.length,
    body: trozo,
  };
  if (seccionPedida) {
    const { heading } = seccionPedida;
    salida.ancla = { id: heading.id, text: heading.text, level: heading.level };
    salida.urlAncla = `${salida.url}#${heading.id}`;
    if (seccionPedida.texto == null) {
      // El ancla existe pero no se la ubica en el markdown: mejor el artículo
      // entero, dicho, que una sección vacía.
      mensajes.push(
        `No pude aislar la sección "${heading.text}" en el cuerpo: te devuelvo el artículo entero. ` +
          'Citá `urlAncla` igual.',
      );
    } else {
      salida.headings = seccionPedida.subheadings;
    }
  }
  Object.assign(salida, contexto);
  if (mensajes.length) salida.mensaje = mensajes.join(' ');

  return salida;
}

/**
 * El idioma en `leer()`, con índice de varios idiomas. El slug casi siempre ya
 * dice el idioma (salió de un hit de `buscar()`), así que sólo se elige cuando
 * hace falta, y cuando se elige se dice:
 *
 *   1. `idioma` pedido y el slug existe en él      -> ese;
 *   2. `idioma` pedido y el slug es de OTRO idioma -> su traducción al pedido
 *      (la del grupo de ESE artículo: mismo doc set, mismo valor del eje),
 *      con `idiomaElegidoPor: 'traduccion'` (el agente pasó el slug del hit en
 *      castellano y quiere la página en inglés); sin traducción, soft-fail
 *      `slug-fuera-del-idioma-pedido`;
 *   3. sin `idioma`, el slug existe en uno solo    -> ese;
 *   4. sin `idioma`, existe en varios              -> el EJE primero: el del
 *      `default` si ahí el eje se resuelve (`idiomaElegidoPor: 'default'`), y
 *      si no, el primero en que se resuelva (`'eje'`): `legal/privacy` con
 *      `version: "19"` que sólo existe en inglés para la 19 no se niega por
 *      estar el castellano en la 18. Si en ninguno se resuelve, el `default`,
 *      y el eje da su soft-fail de siempre.
 *
 * `quiero` llega normalizado y ya validado (existe en el índice). Un slug que
 * no existe en ningún idioma sigue al soft-fail de siempre.
 */
function resolverIdiomaEnLeer(idx, slug, quiero, candidatos, pedidoEje, ejeDe) {
  if (!candidatos.length) return { candidatos };
  const idiomasDelSlug = [...new Set(candidatos.map((a) => a.idioma))];
  if (quiero) {
    const propios = candidatos.filter((a) => a.idioma === quiero);
    if (propios.length) return { candidatos: propios };
    const traducidos = [...new Set(candidatos.map((a) => traduccionDe(idx, a, quiero, pedidoEje)).filter(Boolean))];
    if (traducidos.length) {
      return {
        candidatos: traducidos,
        elegidoPor: 'traduccion',
        mensaje:
          `El slug "${slug}" es de ${idiomasDelSlug.join(', ')}: te devuelvo su traducción a "${quiero}", ` +
          'que tiene otro slug. Citá el `url` de esta respuesta.',
      };
    }
    return {
      salida: {
        encontrado: false,
        motivo: 'slug-fuera-del-idioma-pedido',
        slugPedido: slug,
        idiomaPedido: quiero,
        idiomasDelSlug,
        mensaje:
          `El slug "${slug}" existe en ${idiomasDelSlug.join(', ')} y no tiene traducción a "${quiero}". ` +
          'No te devuelvo otro idioma sin que lo pidas: repetí el `leer()` con uno de esos, y ' +
          'traducí vos al citar.',
        siguientePaso: `leer({ slug: "${slug}", idioma: "${idiomasDelSlug[0]}" })`,
      },
    };
  }
  if (idiomasDelSlug.length === 1) return { candidatos };
  const porDefecto = idx.idiomas.default;
  const orden = [porDefecto, ...idiomasDelSlug.filter((id) => id !== porDefecto)].filter((id) => idiomasDelSlug.includes(id));
  const deIdioma = (id) => candidatos.filter((a) => a.idioma === id);
  const resuelto = orden.find((id) => ejeDe(deIdioma(id)).articulo);
  if (resuelto && resuelto !== orden[0]) {
    return {
      candidatos: deIdioma(resuelto),
      elegidoPor: 'eje',
      mensaje:
        `El slug "${slug}" existe en ${idiomasDelSlug.join(', ')} y no pediste idioma: en "${orden[0]}" no ` +
        `hay uno que corresponda al ${idx.eje.param ?? 'eje'} pedido, así que te devuelvo el de "${resuelto}". ` +
        'Las otras están en `traducciones`.',
    };
  }
  return {
    candidatos: deIdioma(orden[0]),
    elegidoPor: 'default',
    mensaje:
      `El slug "${slug}" existe en ${idiomasDelSlug.join(', ')} y no pediste idioma: te devuelvo ` +
      `"${orden[0]}". Las otras están en \`traducciones\`.`,
  };
}

// ───────────────────────────────────────────────────────────────────── mapa

/**
 * Las secciones cuyo contenido cae bajo el COMODÍN del motor: artículos sin
 * valor de eje, que pasan cualquier filtro y ganan cualquier desambiguación.
 * Vacío si el corpus no tiene comodín (todo eje que no sea `version`) o si no
 * hay un solo artículo así.
 *
 * Se mide sobre los ARTÍCULOS y no sobre `mapa[].ejeValores`, aunque el
 * agregado parezca más barato. El campo `eje` del artículo es contrato del
 * MOTOR —es el que filtra `buscar()` y el que desambigua `leer()`, acá abajo—,
 * mientras que `mapa` lo arma el build de cada consumidor y los tres lo arman
 * distinto: oba mete el `null` en el Set, odumbo lo filtra con un `if` y
 * encima sólo emite el campo cuando el corpus es versionado, y adhoc escribe
 * `ejeValores: [a.eje]` con otra semántica. Derivar de ahí sería cambiar una
 * declaración que se pudre por un agregado que ya divergió.
 *
 * Para qué existe: que la prosa que anuncia el comodín la encienda el
 * CONTENIDO y no una declaración del config. Es el mismo criterio con el que
 * `politicaDeEje` deriva `paises` de `metadata` y no de una lista escrita a
 * mano — una tool que ofrece un filtro sin contenido detrás miente.
 */
function seccionesConComodinEn(idx) {
  const politica = politicaDeEje(idx.build);
  if (!politica.comodin || !politica.campo) return [];
  const secciones = new Set();
  for (const a of idx.articulos) {
    if (a[politica.campo] == null && a.seccion) secciones.add(String(a.seccion));
  }
  return [...secciones].sort();
}

/**
 * `mapa()` — el nivel 1 del progressive disclosure: qué secciones y categorías
 * hay y cuántos artículos tiene cada una.
 *
 * `mapa({ seccion })` es el nivel 1,5: la lista de artículos de UNA sección,
 * para el agente que ya sabe dónde mirar y quiere ver qué hay sin adivinar
 * términos de búsqueda ("¿qué recursos hay?"). Sin `seccion` la respuesta es
 * idéntica a la de siempre, y hay un test que la compara contra la de v0.16.0.
 *
 * Con `seccion`, `articulos` deja de ser el total del corpus y pasa a ser la
 * lista: el total es de todo el índice y acá no dice nada. El árbol `mapa`
 * no viaja — para eso está la llamada sin parámetro.
 *
 * EL ORDEN ES EL DEL ÍNDICE, que es el que emite el build. En tuqui-docs el
 * emisor recorre `docs.json` en orden de navegación, así que es el orden del
 * sidebar; un build que emita en otro orden devuelve ese otro orden. El motor
 * no lo reordena porque no tiene de dónde sacar uno mejor.
 *
 * `categoria` sale del artículo si el build la emite, y si no del slug
 * (`seccion/categoria/…/pagina`): es la misma regla con la que los builds de
 * oba-docs y tuqui-docs arman los nodos del mapa, así que las dos coinciden.
 *
 * PAGINADO como `buscar()`: `PAGINA_MAPA` artículos por página, `page` desde 1,
 * con `total`, `page`, `paginas` y `hayMas`. Una sección grande entera pesa
 * más de lo que conviene meter de una vez en el contexto del agente.
 *
 * CON EJE, un solo valor: el pedido (`version` / `project`) o, si no se pide,
 * el `default` del corpus —el mismo que elige `leer()`, y se anuncia igual con
 * `elegidoPor: 'default'`—. Sin eso, cada slug aparecería una vez por valor.
 * Con eje `version` entran también los artículos fuera del eje, como en el
 * filtro de `buscar()`. Un eje sin `default` y sin valor pedido lista todos.
 *
 * SECCIÓN INEXISTENTE: soft-fail con las secciones válidas en `sugerencias`,
 * las más parecidas primero — el mismo criterio que el `slug-inexistente` de
 * `leer()`: nunca un error seco, siempre por dónde seguir.
 */
function mapaEn(idx, { seccion, page = 1, idioma, ...resto } = {}) {
  const cabecera = {
    schemaVersion: idx.schemaVersion,
    buildId: idx.buildId,
    audiencia: idx.audiencia,
    generadoEl: idx.build.generatedAt,
  };
  // Con idiomas, el mapa es el de UN idioma (el pedido o el `default`, que no
  // se detecta: no hay query), y la cabecera dice cuáles hay. Sin idiomas no
  // cambia nada: ni un campo más.
  const lengua = idx.idiomas.multi ? elegirIdioma(idx, idioma, null) : null;
  if (lengua?.inexistente) return { ...cabecera, ...idiomaInexistente(idx, lengua.inexistente) };
  const delIdioma = (a) => !lengua || a.idioma == null || a.idioma === lengua.idioma;
  const deIdioma = lengua
    ? { idiomas: { default: idx.idiomas.default, valores: idx.idiomas.valores }, idioma: lengua.idioma, idiomaElegidoPor: lengua.elegidoPor }
    : {};
  if (seccion == null) {
    return {
      ...cabecera,
      articulos: lengua ? lengua.articulos.length : (idx.build.articulos ?? idx.articulos.length),
      metadata: idx.build.metadata ?? {},
      ...ejeEnMapa(idx),
      ...deIdioma,
      mapa: lengua ? idx.mapa.filter(delIdioma) : idx.mapa,
    };
  }

  const politica = idx.eje;
  const pedida = String(seccion);
  const pagina = Math.max(1, Math.floor(Number(page) || 1));
  const salida = { ...cabecera, metadata: idx.build.metadata ?? {}, ...ejeEnMapa(idx), ...deIdioma, seccion: pedida };

  const pedido = politica.param ? resto[politica.param] : null;
  const valor = pedido != null ? String(pedido) : politica.default;
  const delValor = (a) =>
    valor == null || String(a[politica.campo]) === valor || (politica.comodin && a[politica.campo] == null);
  if (politica.hay && valor != null) {
    salida[politica.param] = valor;
    if (pedido == null) salida.elegidoPor = 'default';
  }

  const enSeccion = idx.articulos.filter((a) => a.seccion === pedida && delIdioma(a) && (!politica.hay || delValor(a)));
  const total = enSeccion.length;
  const paginas = Math.max(1, Math.ceil(total / PAGINA_MAPA));
  const desde = (pagina - 1) * PAGINA_MAPA;
  const articulos = enSeccion
    .slice(desde, desde + PAGINA_MAPA)
    .map((a) => {
      const ficha = {
        slug: a.slug,
        title: a.title,
        description: a.description,
        categoria: a.categoria ?? String(a.slug).split('/').slice(1, -1).join('/'),
        url: absoluta(a.url, idx.origin),
      };
      // Con eje, cada artículo dice su valor: `null` si está fuera del eje, o
      // cualquiera si el corpus no declara `default` y no se pidió uno.
      if (politica.campo) ficha[politica.param] = a[politica.campo];
      return ficha;
    });
  const paginado = { total, page: pagina, paginas, hayMas: desde + articulos.length < total };
  if (total) return { ...salida, ...paginado, articulos };

  const validas = [...new Set(idx.articulos.filter((a) => delIdioma(a) && (!politica.hay || delValor(a))).map((a) => a.seccion).filter(Boolean))]
    .map((s) => ({ s, parecido: similitud(pedida, s) }))
    .sort((a, b) => b.parecido - a.parecido || a.s.localeCompare(b.s))
    .map(({ s }) => s);
  const enValor = politica.hay && valor != null ? ` para ${politica.param} "${valor}"` : '';
  return {
    ...salida,
    ...paginado,
    articulos: [],
    motivo: 'seccion-inexistente',
    mensaje:
      `No hay ninguna sección "${pedida}"${enValor} en el índice ${idx.buildId}. Las que existen van en ` +
      '`sugerencias`, las más parecidas primero. Repetí `mapa()` con una de esas, o sin ' +
      '`seccion` para ver el árbol entero.',
    sugerencias: validas,
  };
}

// ──────────────────────────────────────────────────────────────── el motor

/**
 * El motor sobre un índice ya leído: `buscar`, `leer`, `mapa` y
 * `seccionesConComodin`, con la misma firma y la misma respuesta que exporta
 * `indice.mjs` para el MCP. El índice se construye una vez, acá.
 *
 * Así lo usa el buscador del sitio, en un worker:
 *
 *   const motor = crearMotor(await (await fetch(url)).json());
 *   motor.buscar({ q, perfil: PERFIL.persona });
 */
export function crearMotor(crudo, entorno = {}) {
  const idx = construirIndice(crudo, entorno);
  return {
    indice: idx,
    buscar: (args) => buscarEn(idx, args),
    leer: (args) => leerEn(idx, args),
    mapa: (args) => mapaEn(idx, args),
    seccionesConComodin: () => seccionesConComodinEn(idx),
  };
}
