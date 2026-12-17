---
title: Censo de díadas
navOrder: 17
translatedFrom: 9087667a130db0e7e39ae872b141523a7fb1e9ab
---

<InterfaceSummary type="DyadCensus">

<InterfaceMeta type="Intérprete de nombres" creates="Vínculos de uno o varios tipos" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

La interfaz «Censo de díadas» es una interfaz de tipo _intérprete de nombres_ que recoge vínculos entre los álteres (cada persona a la que se nombra durante la entrevista) que ya forman parte de la red. En una etapa «Censo de díadas», se pregunta a quienes participan si cada par posible de álteres está unido por un vínculo. Para explicar a la persona participante el propósito de la tarea, coloca una etapa [«Información»](../interface-documentation/information) antes de la etapa «Censo de díadas».

## Configurar la etapa «Censo de díadas» {#configuring-dyad-census}

Una etapa «Censo de díadas» puede incluir varias [preguntas](/es/design-protocols/key-concepts/prompts), cada una de las cuales corresponde a un único tipo de vínculo. Cada par de álteres se considera por separado en cada pregunta.

<AppOnly app="current">

### Tipos de nodo y conexiones permitidas {#node-types-and-allowed-connections}

En un protocolo del esquema 9, cada pregunta de una etapa «Censo de díadas» tiene sus propios tipos de nodo, y una pregunta puede tener más de uno. Los pares sobre los que trata una pregunta salen de los nodos de sus tipos de nodo, así que una pregunta puede tratar sobre personas y la siguiente sobre personas y lugares. Si el tipo de vínculo de una pregunta tiene [conexiones permitidas](/es/design-protocols/key-concepts/codebook#allowed-connections), solo se pregunta por los pares que estas permiten. Architect rechaza una pregunta cuyo tipo de vínculo no permite ningún par de los tipos de nodo de la pregunta. Durante la entrevista, la etapa se omite cuando ninguna de sus preguntas tiene un par de nodos sobre el que preguntar.

Cuando una pregunta tiene varios tipos de nodo, solo puede mostrar como [texto dinámico](/es/design-protocols/key-concepts/piped-text) las etiquetas de los dos nodos del par, y no sus demás atributos. El seguimiento de esta limitación se hace en el [issue #2727](https://github.com/complexdatacollective/network-canvas-monorepo/issues/2727).

### Los pares sobre los que trata una pregunta {#the-pairs-that-a-prompt-asks-about}

En Architect, eliges el **Tipo de vínculo creado** de una pregunta en **Vínculos creados por esta pregunta**. Cada tipo de vínculo se muestra con una flecha si es dirigido, y con un icono de filtro si tiene conexiones permitidas. Un tipo de vínculo cuyas conexiones permitidas no incluyen ningún par de los tipos de nodo de la pregunta aparece atenuado y no se puede elegir. Pasa el puntero por encima de él, o lleva el foco hasta él con el teclado, para ver el motivo y un botón que abre el tipo de vínculo, donde puedes cambiar sus conexiones permitidas.

En **Tipos de nodo**, seleccionas los tipos de nodo de los nodos sobre los que trata la pregunta. Un tipo de nodo que el tipo de vínculo de la pregunta no puede conectar no se puede seleccionar, y el motivo se muestra a su lado. Una pregunta nueva empieza con los tipos de nodo de la pregunta anterior. Si el libro de códigos solo tiene un tipo de nodo, la primera pregunta empieza con ese tipo.

Debajo de los tipos de vínculo, **Pares sobre los que se pregunta a la persona participante** tiene una fila por cada par de tipos de nodo de la pregunta, incluido cada tipo de nodo emparejado consigo mismo. Cada fila muestra cuántas preguntas responde la persona participante sobre cada par de nodos de esos tipos:

- **Una pregunta sobre cada par** para un tipo de vínculo no dirigido.
- **Dos preguntas sobre cada par, una por cada dirección** para un tipo de vínculo dirigido cuyas conexiones permitidas incluyen ambas direcciones.
- **Una pregunta sobre cada par, en la dirección de la flecha** para un tipo de vínculo dirigido cuyas conexiones permitidas solo incluyen una dirección. La flecha apunta del tipo de nodo del inicio de cada vínculo al tipo de nodo de su final.
- **No se pregunta** para un par de tipos de nodo que las conexiones permitidas no incluyen.

La indicación de **Texto de la pregunta** explica lo que ve la persona participante y en qué dirección va cada vínculo nuevo.

### Tipos de vínculo dirigidos {#directed-edge-types}

Si el tipo de vínculo de una pregunta es [dirigido](/es/design-protocols/key-concepts/codebook#directed-edge-types), se pregunta dos veces por cada par, una por cada dirección, en dos pantallas seguidas. Una flecha entre los dos nodos muestra la dirección por la que se pregunta, y se usa el mismo texto de la pregunta en ambas direcciones. Una dirección que ya tiene un vínculo aparece respondida con «sí», y responder «no» elimina solo el vínculo en la dirección por la que se pregunta. Se omite una dirección que las conexiones permitidas no permiten.

Una pregunta con un tipo de vínculo dirigido puede mostrar hasta el doble de pantallas que una con un tipo no dirigido: n(n-1) para n álteres.

</AppOnly>

### Buenas prácticas {#best-practices}

<GoodPractice>

Usa esta interfaz para animar a quienes participan a añadir vínculos que quizá no habían tenido en cuenta.

</GoodPractice>

### Qué evitar {#try-to-avoid}

<BadPractice>

Usar esta interfaz con un gran número de álteres da lugar a un gran número de pantallas. El número de pares crece rápidamente con el número de álteres: n álteres suponen n(n-1)/2 pares por pregunta.

</BadPractice>
