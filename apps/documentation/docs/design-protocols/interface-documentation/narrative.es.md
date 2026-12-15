---
title: Narrativa
navOrder: 10
translatedFrom: b22e037f2d4d088c74e8baed7b4de72e9359032d
---

<InterfaceSummary type="Narrative">

<InterfaceMeta type="Visualización de datos" creates="No crea datos" usesprompts="false">

</InterfaceMeta>

</InterfaceSummary>

Las interfaces «Narrativa» y [«Sociograma»](/es/design-protocols/interface-documentation/sociogram) son las dos interfaces de visualización basadas en un lienzo de Network Canvas. En una etapa «Sociograma», quienes participan construyen la imagen espacial de su red colocando a sus álteres (cada persona a la que se nombra durante la entrevista) y dibujando los vínculos que los unen. La interfaz «Narrativa» es su complemento de solo visualización: toma una red que la persona participante ya ha dispuesto (normalmente en una etapa «Sociograma») y se la vuelve a mostrar para conversar abiertamente sobre ella, en un diálogo que guía quien investiga. No registra ningún dato nuevo propio.

Como no recopila nada, la interfaz «Narrativa» está pensada para el trabajo cualitativo. Representa sobre la red visual datos recopilados en otras partes de la entrevista (pertenencia a grupos, atributos y tipos de vínculo), para que la persona participante y quien investiga puedan comentar conjuntamente la imagen y analizar a fondo lo que muestra.

## Vistas predefinidas {#presets}

Todo lo que configuras en una etapa «Narrativa» se guarda en una o varias **vistas predefinidas** (configuraciones de visualización de la red que defines en una etapa «Narrativa»). Una vista predefinida es una vista guardada de la red que combina hasta cuatro elementos:

| Elemento                      | Qué hace                                                                                                                                                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Disposición** (obligatoria) | La disposición cuyas posiciones colocan los nodos. Solo aparecen los álteres que ya tienen una posición en esta disposición, así que elige una que haya rellenado una etapa anterior, como la disposición de una etapa «Sociograma».                |
| **Grupos** (opcional)         | Un atributo categórico que se dibuja como envolventes convexas de color y semitransparentes detrás de los nodos que comparten cada valor. Un nodo con varios valores aparece dentro de varias envolventes superpuestas.                             |
| **Vínculos** (opcional)       | Uno o varios tipos de vínculo que se dibujan entre los nodos.                                                                                                                                                                                       |
| **Resaltados** (opcional)     | Uno o varios resaltados. Cada resaltado usa un atributo booleano o, en un protocolo del esquema 9, un atributo booleano por cada tipo de nodo al que se aplica. Mientras un resaltado está activado, se resaltan los nodos cuyo valor es verdadero. |

<AppOnly app="current">

En un protocolo del esquema 9, la disposición de una vista predefinida es una [disposición](/es/design-protocols/key-concepts/codebook#layouts) del libro de códigos y no un atributo de disposición, y sus resaltados son entradas que etiquetas tú. La [configuración que se describe más abajo](#configuring-presets-in-architect) explica ambas cosas.

</AppOnly>

Cada vista predefinida tiene una etiqueta que la identifica en la interfaz. Durante la entrevista, un selector flotante de vistas predefinidas permite a quien investiga o a la persona participante pasar de una vista predefinida a otra y mostrar u ocultar los grupos, los vínculos y los resaltados. Cuando una vista predefinida tiene varios resaltados, quien investiga o la persona participante elige cuál se muestra en cada momento en una lista que muestra la etiqueta que has dado a cada resaltado. Los tipos de vínculo que dibuja una vista predefinida también se enumeran con las etiquetas que les has dado. Nada de lo que se hace aquí se guarda en los datos: la interfaz «Narrativa» se limita a leerlos.

<AppOnly app="current">

Una vista predefinida también puede tener un **filtro**: reglas que eligen qué parte de la red muestra esa vista predefinida. Cada vista predefinida tiene su propio filtro, así que una misma etapa puede mostrar toda la red en una vista predefinida y solo una parte en otra; por ejemplo, todas las personas en la primera vista y solo los familiares en la segunda.

</AppOnly>

![Un ejemplo de vista predefinida de una etapa «Narrativa», con nodos resaltados, vínculos entre ellos y envolventes de color de los grupos](/assets/img/interface-documentation/narrative/narrative-example.png)

## Configurar las vistas predefinidas en Architect {#configuring-presets-in-architect}

<AppOnly app="current">

En un protocolo del esquema 9, una etapa «Narrativa» puede mostrar nodos de más de un tipo, como personas y los lugares donde se reúnen. Un nodo solo aparece en una vista predefinida si tiene una posición en la disposición de esa vista predefinida.

Una etapa «Narrativa» necesita al menos una vista predefinida. En cada vista predefinida se definen:

- **Etiqueta de la vista predefinida**: un nombre corto, visible para quienes participan, que se muestra en el selector de vistas predefinidas.
- **Disposición**: la disposición del libro de códigos que se usa para colocar los nodos en esta vista predefinida. Elige una disposición en la que una etapa «Sociograma» o «Compositor de redes» anterior haya colocado nodos.
- **Atributo de agrupación** (opcional): un atributo categórico que se usa para dibujar envolventes convexas alrededor de los nodos que comparten cada valor. Esta opción solo se ofrece cuando la etapa tiene un solo tipo de nodo.
- **Vínculos mostrados** (opcional): uno o varios tipos de vínculo que se dibujan. Cada tipo de vínculo que eliges también necesita una etiqueta, que quienes participan ven en el selector de vistas predefinidas. La etiqueta es inicialmente el nombre del tipo de vínculo, y puedes traducirla como cualquier otra cadena traducible. Un vínculo dirigido se dibuja con una punta de flecha en su destino y, cuando hay vínculos en ambas direcciones entre dos nodos, se dibuja una sola línea con una punta de flecha en cada extremo.
- **Resaltados** (opcional): uno o varios resaltados, que se añaden con **Añadir un resaltado**. Cada resaltado tiene una **Etiqueta del resaltado**, que quienes participan ven en el selector de vistas predefinidas, y un atributo booleano por cada tipo de nodo al que se aplica. Al activar el resaltado, se resaltan los nodos de cada uno de esos tipos cuyo atributo es verdadero. Puedes traducir la etiqueta como cualquier otra cadena traducible (consulta [Traducir tu protocolo](/es/design-protocols/tutorials/translating-your-protocol#labels-in-a-narrative-stages-legend)).

Mover un nodo durante la entrevista no cambia su posición en la disposición.

</AppOnly>

<AppOnly app="classic">

Una etapa «Narrativa» necesita al menos una vista predefinida. En cada vista predefinida se definen:

- **Etiqueta de la vista predefinida**: un nombre corto, visible para quienes participan, que se muestra en el selector de vistas predefinidas.
- **Atributo de disposición**: el atributo que se usa para colocar los nodos en esta vista predefinida.
- **Atributo de agrupación** (opcional): un atributo categórico que se usa para dibujar envolventes convexas alrededor de los nodos que comparten cada valor.
- **Vínculos mostrados** (opcional): uno o varios tipos de vínculo que se dibujan. Cada tipo de vínculo que eliges también necesita una etiqueta, que quienes participan ven en el selector de vistas predefinidas. La etiqueta es inicialmente el nombre del tipo de vínculo, y puedes traducirla como cualquier otra cadena traducible.
- **Resaltado de nodos** (opcional): uno o varios atributos booleanos; los nodos cuyo valor es verdadero se resaltan mientras la vista predefinida está activa. Cada atributo que eliges también necesita una etiqueta, que quienes participan ven en el selector de vistas predefinidas. Inicialmente, la etiqueta es el nombre del atributo, y puedes traducirla como cualquier otra cadena traducible (consulta [Traducir tu protocolo](/es/design-protocols/tutorials/translating-your-protocol#labels-in-a-narrative-stages-legend)).

</AppOnly>

Las opciones de grupos, vínculos y resaltado se eligen entre los atributos que ya hay en tu libro de códigos, así que define los atributos que necesita una vista predefinida antes de crearla.

### Filtrar una vista predefinida {#filtering-a-preset}

<AppOnly app="current">

Activa **Filtro de la vista predefinida** en una vista predefinida para limitarla a una parte de la red. El filtro se crea con reglas, igual que un [filtro de red](/es/design-protocols/key-concepts/network-filtering) en cualquier otra etapa: cada regla comprueba un atributo de un nodo, o si un nodo tiene un vínculo de un tipo determinado, y tú eliges si un nodo debe cumplir todas las reglas o basta con que cumpla alguna. Una vista predefinida con filtro dibuja solo los nodos que cumplen las reglas, y solo los vínculos entre ellos.

Una vista predefinida sin filtro muestra a todas las personas que tienen una posición en su disposición. La etapa «Narrativa» no tiene un filtro propio, así que, para mostrar la misma parte de la red en toda la etapa, pon el mismo filtro en cada vista predefinida.

Al cambiar de vista predefinida durante la entrevista, también cambia el filtro. Los nodos que la nueva vista predefinida excluye desaparecen del lienzo, y aparecen los que incluye.

Una etapa «Narrativa» se omite de la entrevista cuando ninguna de sus vistas predefinidas tiene a nadie que mostrar, salvo que **Dibujo libre** esté activado.

</AppOnly>

<AppOnly app="classic">

En Architect Classic, el filtro pertenece a toda la etapa «Narrativa» y se aplica a todas las vistas predefinidas. Para definirlo, activa **Filtrado de red** en el editor de la etapa (consulta [Filtrado de la red](/es/design-protocols/key-concepts/network-filtering)).

</AppOnly>

### Fondo {#background}

Como en una etapa «Sociograma», el fondo de una etapa «Narrativa» puede ser una serie de círculos concéntricos o una imagen de fondo personalizada. Como imagen de fondo funciona mejor un SVG adaptable, porque mantiene legibles las zonas y las etiquetas cuando cambia la forma del lienzo. Consulta [Crear imágenes de fondo adaptables](/es/design-protocols/tutorials/responsive-svg-backgrounds) para saber cómo prepararlo.

### Comportamientos {#behaviors}

Tres comportamientos de la etapa cambian la forma en que quienes participan pueden interactuar con el lienzo:

- **Disposición automática** aplica una disposición dirigida por fuerzas que ajusta ligeramente las posiciones guardadas de los nodos y acerca los nodos agrupados hasta reunirlos en sus envolventes. Si está desactivada, se muestran las posiciones de la disposición de la vista predefinida tal como se dispusieron.
- **Permitir cambiar la posición** permite a la persona participante arrastrar los nodos por el lienzo.
- **Dibujo libre** activa las herramientas de anotación, para que la persona participante o quien investiga pueda dibujar a mano alzada sobre la red con el ratón, con un dedo o con un lápiz óptico.

<AppOnly app="current">

### Personalizar la redacción predeterminada {#customize-built-in-wording}

La sección **Personalizar la redacción predeterminada** del editor de etapas contiene los encabezados de los paneles, en **Específica de esta etapa**. Cada encabezado empieza con la redacción de Network Canvas, en todos los idiomas para los que Network Canvas la tiene, y puedes cambiarla y traducirla como cualquier otra cadena traducible. Tu protocolo solo conserva la redacción que cambias (consulta [Palabras que aporta Network Canvas](/es/design-protocols/tutorials/translating-your-protocol#words-network-canvas-supplies)). Un encabezado solo está en la sección mientras alguna vista predefinida resalta atributos, muestra vínculos o agrupa nodos, y se elimina cuando ninguna lo hace.

La información emergente de las herramientas de dibujo es la misma en todas las etapas «Narrativa», así que sus cadenas están en **Compartida por todas las etapas de este tipo**, en la misma sección, cuando **Dibujo libre** está activado. Un cambio en ellas se aplica a todas esas etapas y se guarda cuando guardas la etapa. Son tres cadenas: **Información emergente de activar o desactivar el dibujo** es la del botón que activa y desactiva el dibujo; **Información emergente de congelar o descongelar las anotaciones**, la del botón que congela y descongela las anotaciones, y **Información emergente de restablecer las anotaciones**, la del botón que las borra.

La información emergente de los botones que pausan y reanudan la disposición automática forma parte de la [redacción de la entrevista](/es/design-protocols/tutorials/translating-your-protocol#interview-text), compartida con la interfaz «Sociograma», y se reformula y traduce en la tabla de traducciones, en **Botones**.

</AppOnly>

## Diseñar las vistas predefinidas en función de tus preguntas de investigación {#designing-presets-around-your-research-questions}

Una vista predefinida es una lente a través de la cual mirar la red, así que diseña cada una para abrir una línea de preguntas concreta que quieras plantear en la entrevista. Mantén cada vista predefinida centrada en un aspecto: una idea clara por vista es más fácil de interpretar para la persona participante y más fácil de comentar para ti.

<GoodPractice>

Da a cada vista predefinida un único enfoque que corresponda a una pregunta, y ponle una etiqueta acorde; por ejemplo, una vista «Apoyo» que resalte quién presta apoyo, o una vista «Grupos» que muestre cómo se divide la red en comunidades. La etiqueta es visible para la persona participante, así que un nombre corto y significativo le ayuda a seguir la conversación cuando cambias de vista.

</GoodPractice>

<AppOnly app="classic">

<GoodPractice>

Reutiliza la disposición que quienes participan rellenaron en una etapa [«Sociograma»](/es/design-protocols/interface-documentation/sociogram) anterior, porque la interfaz «Narrativa» solo muestra los álteres que tienen una posición en la disposición de la vista predefinida. Así se reproduce la colocación de la red que hizo cada participante, en lugar de empezar con un lienzo vacío.

</GoodPractice>

</AppOnly>

<AppOnly app="current">

<GoodPractice>

Elige la disposición en la que quienes participan colocaron nodos en una etapa [«Sociograma»](/es/design-protocols/interface-documentation/sociogram) anterior, porque la interfaz «Narrativa» solo muestra los nodos que tienen una posición en la disposición de la vista predefinida. Así se reproduce la colocación de la red que hizo cada participante, en lugar de empezar con un lienzo vacío.

</GoodPractice>

</AppOnly>

<AppOnly app="current">

<GoodPractice>

Usa los filtros de las vistas predefinidas para pasar de toda la red a la parte de la que trata una pregunta. Una primera vista predefinida sin filtro muestra a todas las personas; las siguientes pueden limitarse a la familia, a las personas que prestan apoyo o a las personas conectadas por un tipo de vínculo, todo ello sin salir de la etapa ni perder la disposición que hizo la persona participante.

</GoodPractice>

</AppOnly>

## Registrar la conversación {#capturing-the-conversation}

Las anotaciones del dibujo libre son una ayuda para la conversación en directo, no datos guardados. Una anotación desaparece al cabo de unos segundos salvo que la congeles, y nada de lo que se dibuja en el lienzo se registra con la entrevista. Como la interfaz «Narrativa» no recopila nada por sí misma, planifica por separado cómo vas a registrar la conversación que suscita; por ejemplo, con software de grabación de pantalla y de audio para conservar un registro de lo que se dice y se dibuja.

### Qué evitar {#try-to-avoid}

<BadPractice>

No dependas de la interfaz «Narrativa» para recopilar datos. Es de solo visualización; si necesitas registrar un atributo o un vínculo que la persona participante señala mientras habla, recógelo en una etapa que recopile datos, como una etapa [«Sociograma»](/es/design-protocols/interface-documentation/sociogram) o un intérprete de nombres.

</BadPractice>

<BadPractice>

Evita sobrecargar una sola vista predefinida con todos los grupos, tipos de vínculo y atributos a la vez. Una vista densa es difícil de interpretar y de comentar. Separa los distintos aspectos en vistas predefinidas diferentes y cambia de una a otra.

</BadPractice>
