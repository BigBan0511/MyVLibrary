# MyVLibrary

[English](README.md) · **Español**

Tu biblioteca de Playnite convertida en una estantería de juegos físicos.

Cada juego es una caja. La sacas, le quitas el precinto, la abres y metes el disco en el aparato para jugar. La descripción y la ficha del juego están en el manual de dentro, y la contraportada lleva el resumen.

Cada sistema tiene su sitio. Los juegos de PC están en una balda sobre una mesa con un PC beige de los 90 y una pizarra que apunta a rotulador lo que tienes en la mano. Los de cada consola están en un mueble bajo de la tele: te sientas en la alfombra, con la tele a la altura de los ojos y la consola en el suelo, delante. Tus películas pueden tener un videoclub (Jellyfin) y tu música una tienda de discos (Navidrome). Y pasada la última sala hay una mesa de casino con una ruleta para cuando no sabes a qué jugar.

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/T4Y129OF2M)

![La mesa del PC](docs/mesa-pc.jpg)

![La sala de la tele](docs/sala-tv.jpg)

## Qué hace

### Tu biblioteca, en estanterías

- **Tu biblioteca real.** Carátulas, fondos, descripciones, tiempo jugado, estados y categorías salen de Playnite. El estado, las categorías, el favorito, la valoración (estrellas) y las notas que cambies en la estantería se guardan en Playnite. Nada cambia solo.
- **Una sala por sistema.** Con los botones ‹ › junto al nombre del sistema (o Q / E, LB / RB) vas de un sistema a otro. Solo salen los sistemas que tienes en Playnite. El PC va en la mesa; el resto, en la sala de la tele, con tele de tubo hasta la generación de PS2 y tele plana a partir de PS3, Xbox 360 y Wii.
- **Tres diseños.** Salas por sistema (el de las imágenes), una sola balda larga sobre la mesa con la tele y la consola, o una fila de estanterías (una por estado, categoría o plataforma). Se cambia en Ajustes → Estantería → Diseño.
- **Lomos o portadas.** El selector Lomos | Portadas de arriba (G en el teclado, X en el mando) pone todas las cajas de la balda de frente, como las novedades de una tienda, o otra vez de lado con el lomo a la vista. De frente caben menos por balda, así que hay más páginas (la rueda del ratón las pasa). Lo demás (salas, estantes, filtro, buscar, el escaparate) funciona igual, y se queda como lo dejes. También en Ajustes → Estantería → Cajas en la balda.
- **Estantes.** Las pestañas de debajo de la barra de arriba eligen qué hay en la balda: todos los juegos o un estado (Jugando, Superados…). Ajustes → Estantería → Estantes los agrupa por categoría, plataforma o formato. Si hay más pestañas de las que caben, se recorren con la rueda del ratón; si una balda está llena, tiene páginas («Siguiente», abajo).
- **Orden y búsqueda.** El orden va al lado de las pestañas (A–Z, horas jugadas, jugados hace poco, añadidos hace poco o año), y la / lleva al buscador de arriba.
- **Favoritos.** La estrella que hay junto al título en la ficha de un juego pone la marca de favorito de Playnite. Tus favoritos tienen su propio estante, ★ Favoritos, al lado de Todos, y el botón Filtro tiene la opción Solo los favoritos; un favorito también enseña su estrella al pasar por encima.
- **Filtros.** El botón Filtro de arriba enseña todos los juegos, solo los instalados, solo tus favoritos o solo los que deja pasar uno de los filtros que tengas guardados en Playnite. Con F en el teclado (Y en el mando) pasas al siguiente. Cada opción dice cuántos juegos deja, y la que no deja ninguno no se puede elegir. Las salas que se quedan vacías no aparecen.

![Las cajas de frente](docs/portadas.jpg)

### Un juego en la mano

- **La ficha.** Al sacar un juego se abre su ficha a la derecha: estado, horas, cuánto hace que no juegas, logros, de qué va y las imágenes de su caja, con las que faltan marcadas. Todo lo que edita el juego (formato, plataforma, instalación, manual y categorías) queda plegado en **Editar la ficha**. **Ocultar** pliega la ficha (I en el teclado, Back / View en el mando), y Ajustes → Al jugar → Ficha al sacar un juego elige si sale abierta o plegada.
- **Jugar ya.** **Jugar** en la ficha (o la P) lo hace todo de una vez: quita el precinto si lo tiene, abre la caja y mete el disco. **Abrir la caja** (Intro) sigue ahí para hacerlo paso a paso.
- **Anterior y siguiente.** ← y → (LB / RB o la cruceta en el mando, Anterior y Siguiente en la barra de abajo) dejan el juego en su sitio y sacan el de al lado, sin volver a la balda; al final de una página siguen por la siguiente.
- **Darle la vuelta.** F (Y en el mando), un clic en la caja o arrastrarla la gira hasta la contraportada.

![Un juego en la mano](docs/en-la-mano.jpg)

### Las cajas

- **El formato que quieras.** Cada juego de PC puede ir en una caja DVD, una caja de CD, una caja de CD grande (como las de PlayStation o Dreamcast PAL), una caja grande de cartón, una caja de disquetes de 3½" de finales de los 90 o una caja de cartucho de 16 bits. Lo eliges en la ficha del juego (Editar la ficha → Formato) y puedes mezclarlos en la misma balda. Si no eliges nada, va según el año: disquetes antes de 1994, caja de CD de 1994 a 2003 y DVD después.
- **Cada consola, con su formato.** Los juegos de consola van en la caja y el medio de su sistema: PlayStation en caja de CD grande, PS2 y posteriores en caja DVD, Super Nintendo, Nintendo 64 o Switch en cartucho… Así la consola siempre recibe lo que espera. Si quieres cambiarlos, en Ajustes → Cajas → Formato en consolas elige «Libre».
- **Escaneos reales: portada, contraportada, lomo, disco, manual.** Cada caja puede llevar la contraportada, el lomo y el disco (o la etiqueta del cartucho) reales de tu copia y la portada de su manual, y una portada escaneada sale tal cual está impresa. Se añaden desde la ficha (La caja): un escaneo completo (contraportada, lomo y portada en una sola imagen, que se corta según las proporciones de la caja) o cada parte por separado, portada incluida. Se guardan en la carpeta ExtraMetadata del juego (`ExtraMetadata\games\<id del juego>\`), y también se usan las que otras herramientas dejen ahí con los nombres habituales: `Front`, `Box - Front`, `Back`, `Box - Back`, `Spine`, `Box - Spine`, `Disc`, `Cart - Front`, `Manual`, `Full`, `Box - Full`… en PNG, JPG o WebP.
- **Imágenes de internet.** No hace falta buscarlas a mano: **Buscar en internet** (o **Buscar lo que falta**) en la ficha abre una ventana que busca el juego por nombre y sistema. Sus pestañas son sitios distintos donde buscar:
  - **LaunchBox**: la base de datos de juegos de [LaunchBox](https://gamesdb.launchbox-app.com/) (gratuita y sin cuenta), con todas las imágenes que tiene de la caja entera: portadas, contraportadas, lomos, escaneos completos, discos y etiquetas de cartucho, de cada región.
  - **Steam**: la portada vertical de la biblioteca de Steam del juego, sacada de la tienda. No pide clave.
  - **SteamGridDB**: portadas hechas por la gente de [SteamGridDB](https://www.steamgriddb.com/). Pide una clave gratuita y tuya: se crea en steamgriddb.com, en Preferencias → API, y se pega en la propia ventana o en Ajustes → Cajas → Clave de SteamGridDB. Se queda en tu ordenador.
  - **libretro**: cajas escaneadas de consolas antiguas, de las listas de miniaturas de libretro (si su servidor no responde, de su copia en GitHub). No pide clave.

  Un clic en una imagen la guarda como la de ese tipo, igual que si la hubieras añadido tú («Usar y ajustar el encuadre» pasa directamente a encuadrarla). En **Ajustes → Cajas → Imágenes de internet**, **Rellenar lo que falte** recorre la sala en la que estás (o toda la biblioteca) y pone la contraportada, el lomo y el disco de LaunchBox a los juegos que no los tienen, solo cuando el juego coincide sin duda (mismo nombre, mismo sistema y ninguno igual de parecido); lo que ya tienes no se toca. Ahí también se elige de qué región se prefieren (España, Europa, Norteamérica o Japón). La primera vez se descarga la base de datos de LaunchBox (unos 110 MB) y solo se guarda un índice pequeño; **Actualizar la base de datos** la vuelve a descargar.
- **Lomos ilustrados.** Un juego sin escaneo del lomo lleva uno hecho con sus propias imágenes: una franja de su imagen de fondo (o de su portada) a lo largo del lomo, encima su logo si Extra Metadata Loader lo tiene (si no, el título), el sistema arriba y el año al pie. Ajustes → Cajas → Lomos → Lisos vuelve a los lomos lisos del color de la portada. Las portadas reales se ven tal cual, sin franja encima salvo que elijas una (ver el banner de la plataforma).
- **El banner de la plataforma.** Las cajas de las tiendas llevan arriba una franja con el nombre de la consola. MyVLibrary no trae ninguna (son marcas), pero puedes poner las tuyas: en **Ajustes → Cajas → Banner de la plataforma → Elegir carpeta**, señala una carpeta con una imagen por plataforma, con su nombre (`Sony PlayStation 2.png`, `sony_playstation2.png`, `PS2.png`…; PNG, JPG, WebP, en la carpeta o en las de dentro). Las carpetas de banners que traen algunos temas de Playnite sirven tal cual. Te dice qué plataformas tuyas se quedan sin él. La carpeta solo se lee. Las portadas escaneadas conservan la franja con la que se imprimieron, y en la ventana **Ajustar encuadre** hay un interruptor para quitársela a un juego suelto. El mismo banner va también en la etiqueta de los cartuchos y al pie de los discos, salvo en los que tienen su foto o escaneo; si solo lo quieres en las cajas, elige **Solo en la portada**.
- **El banner de la tienda, en los juegos de PC.** Con **Ajustes → Cajas → Banner de la tienda → Elegir carpeta**, los juegos de PC llevan el banner de donde vienen (Steam, GOG, Epic…) en lugar del de PC. La carpeta tiene una imagen por tienda, con el nombre que tenga la fuente del juego en Playnite (`Steam.png`, `GOG.png`, `Mis juegos.png`…); también valen las que algunos temas guardan con el identificador de la biblioteca. Si no hay imagen con el nombre de la fuente, se usa la de la biblioteca que trajo el juego, y si tampoco la hay, el banner de la plataforma. Los juegos de consola llevan siempre el de su consola.
- **Encuadre.** Si una imagen se corta o se pasa (el borde blanco del escáner, un lomo más ancho de lo que espera la caja, una foto del disco), **Ajustar encuadre** en la ficha la abre entera con un recuadro encima. Lo que queda dentro del recuadro va a esa cara de la caja: arrastra el recuadro o sus bordes, acerca y aleja con la rueda y, en un escaneo completo, lleva las dos líneas a los cantos del lomo. **Detectar bordes** quita el borde del escáner solo (y en un escaneo completo busca también el lomo), **Rellenar** y **Entera** lo encuadran sin estirarlo, **Toda la imagen** la estira entera a la cara y **Girar 90°** pone de pie una imagen que venía tumbada. Cada cara tiene su pestaña: el escaneo completo entero y luego la portada, la contraportada y el lomo (si salen del escaneo completo, cada una se encuadra dentro de su parte), el manual y el disco. Sin un escaneo del manual, su portada se hace con la imagen de la portada: encuádrala ahí y, si quieres, quítale la franja «Manual de instrucciones». Una vista previa enseña cada cara tal como va a quedar, y la caja que tienes en las manos cambia mientras ajustas. También sirve para la portada normal de Playnite. El encuadre se guarda junto a las imágenes (`MyVLibrary.json` en la misma carpeta); si cambias una imagen, su encuadre se olvida.
- **Carátulas nítidas.** La caja que tienes en las manos se imprime al doble de detalle (portada y contraportada, con la carátula pedida a Playnite al doble de tamaño), y todas las carátulas se dibujan más definidas. Con los gráficos en Rápido se dibujan con el detalle normal.
- **El manual de verdad.** Si tienes el manual del juego en PDF (un escaneo del de papel), la fila *Manual del juego* de la ficha lo coge (**Elegir un PDF**, con la ventana de archivos de Playnite). Se guarda en la carpeta ExtraMetadata del juego como `Manual.pdf` y, si el juego ya tiene un PDF en el campo Manual de Playnite (un archivo o una dirección web), se usa ese sin hacer nada. El librito enseña entonces sus páginas de verdad, de dos en dos, con tus notas y la tarjeta de registro al final, y su primera página pasa a ser la portada del manual dentro de la caja. Si no hay, el manual es el que hace MyVLibrary con los datos del juego.
- **La plataforma correcta.** Si Playnite tiene un juego en la plataforma equivocada (el Dishonored como de Xbox 360 cuando el tuyo es el de PC), la lista Plataforma de la ficha la cambia en Playnite, y al devolver la caja va a la sala de ese sistema.
- **Esquinas como las reales.** Una caja de DVD apenas está redondeada y una de cartón es cuadrada. Si prefieres el aspecto más suave: Ajustes → Cajas → Esquinas de las cajas → Redondeadas.
- **Precinto y polvo.** Un juego que nunca has abierto llega precintado: tira de la lengüeta roja para quitar el precinto (Ajustes → Cajas → Precinto: Preguntar, A mano o Quitar solo). Lo que llevas tiempo sin tocar coge polvo, y se quita frotando la caja.

![Imágenes de internet](docs/imagenes-internet.jpg)

### Jugar

- **Aparatos para cada medio.** El PC tiene bandeja de CD que sale y entra, disquetera con su luz y una ranura de cartuchos arriba. La consola genérica ID-2 tiene ranura de discos, disquetera y ranura de cartuchos. El disco, el disquete o el cartucho entran por donde les toca.
- **Jugar de verdad.** Al meter el disco, Playnite arranca el juego. Mientras juegas, la tele lo enseña y la caja espera cerrada junto al aparato. Al cerrar el juego, la caja se abre, el disco vuelve solo a ella y la caja vuelve a su sitio en la estantería. Si Playnite da el juego por cerrado pero sigue abierto algún programa de su carpeta, el disco se queda dentro hasta que lo cierres y ese tiempo se suma a tus horas.
- **Instalar desde la ficha.** Dentro de Playnite, la ficha tiene una fila Instalación: instalarlo o desinstalarlo (se encargan Playnite y la tienda del juego), abrir su carpeta, verlo en Playnite o marcarlo como instalado o no instalado cuando Playnite lo tiene mal. Marcarlo solo cambia lo que Playnite tiene apuntado: no instala ni borra nada.
- **Tráiler.** La tele y la contraportada ponen el tráiler del juego: el de Extra Metadata Loader si lo tienes, o el vídeo que venga en la descripción. Ajustes → Al jugar → Tráiler: con sonido, sin sonido o sin tráiler.

![Una caja abierta en el estudio](docs/caja-abierta.jpg)

### La ruleta y la caracola parlante

- **Para cuando no sabes a qué jugar.** El botón Ruleta de arriba (R en el teclado, Back / View en el mando) te lleva a una mesa de casino pasada la última sala. Eliges qué juegos van en la rueda: todos, un estado, una categoría o un sistema, uno de tus filtros guardados de Playnite o los que marques a mano, y si quieres solo los instalados. Cada casilla lleva la carátula de un juego.
- **Tirar.** Cuando la bola se para, **Ir a por él** te lleva a la sala de ese juego y te lo pone en las manos.
- **¿No te apetece ese?** **Quitar y tirar otra vez** (X) lo deja fuera de la rueda hasta que salgas de la mesa (**Volver a ponerlos** los devuelve); con los juegos marcados a mano, lo desmarca. Los que marcas van en una lista aparte, arriba, encima del resto.

![La ruleta](docs/ruleta.jpg)

- **La caracola parlante.** Al lado de la ruleta hay otra mesa con un nautilo sobre un pie de latón. Se cambia con **Ruleta | Caracola** en el panel (Q / E, LB / RB). Tira del cordón, con el ratón o con Intro, y una voz de ordenador te dice a qué jugar. Elige entre los mismos juegos que la rueda, sin el límite de 37.
- **Su voz.** Habla con las voces instaladas en Windows, sin enviar nada por internet. Si tienes alguna de Loquendo, usa esa, tal cual suena; en el panel puedes elegir otra. La extensión no trae ninguna voz.
- **Las voces de tu Applio (opcional).** Si tienes [Applio](https://github.com/IAHispano/Applio) 1.x instalado, sus voces salen en la misma lista, y puedes subirles o bajarles el tono. Una voz de Windows lee el título y Applio la cambia, sin abrir su ventana, sin internet y sin escribir en su carpeta. La primera vez puede tardar un minuto; después, el siguiente título se prepara antes de tirar del cordón, y los ya dichos se guardan (hasta 200 MB). Applio se cierra solo a los pocos minutos sin usarlo, al empezar un juego y al salir de Playnite. Si no lo encuentra, elige **Usar voces de Applio…** en la lista.

### Aspecto

- **Luz de cine y estudio.** La habitación está a oscuras, con un foco cálido desde arriba a la izquierda y un poco de grano de película. Al sacar algo de la estantería, la habitación se funde tras un fondo gris de estudio y unas ventanas de luz iluminan la caja: se gira hacia ti al abrirse y se asienta con un pequeño rebote al cerrarse, puedes arrastrarla para girarla en la mano y sus esquinas sueltan pequeños destellos. Para seguir viendo la habitación detrás: Ajustes → Al jugar → Al sacar algo de la estantería → En la habitación.
- **Mirar de cerca.** La estantería se encuadra de cerca para que los juegos se vean grandes: la vista abarca los juegos de la página (cuantos menos hay, más se acerca) y se desliza por la balda según mueves el ratón. Ajustes → Estantería → Vista de la estantería → Toda la sala enseña también la mesa o la tele, y Más cerca deja la vista acercada siempre. Pasa el ratón por encima de un juego, o llega a él con el mando, y la vista se acerca para que leas bien los lomos; elige cuánto en Ajustes → Estantería → Zoom al pasar por encima (Suave, Normal, Mucho o No). Ajustes → Estantería → Rueda del ratón → Acerca y aleja hace que la rueda acerque hacia donde apuntas (entonces las páginas se pasan con los botones y las flechas). En el teclado, + y − acercan y alejan, y 0 vuelve.
- **El escaparate.** Si dejas la estantería sin tocar un rato, se enseña sola, como un escaparate: la vista se acerca a un juego y a otro, saca alguno de vez en cuando para darle la vuelta y pasa a la sala o al estante siguiente, en silencio y con la barra de arriba apagada. Se para con cualquier tecla, clic o botón del mando (esa primera pulsación no hace nada más) y también al mover el ratón; vuelves a la sala y al estante en los que estabas, salvo que tuviera un juego fuera, que se queda en tus manos. Ajustes → Sala → Escaparate: a los 1, 3 o 10 minutos, o nunca. Solo empieza con la estantería en reposo y su ventana en uso.
- **Fluida en cualquier tarjeta gráfica.** Ajustes → Gráficos. Automático (lo que viene puesto) mira cuántas imágenes por segundo consigue la habitación y, cuando no llegan, la dibuja un poco menos nítida, y más nítida otra vez cuando va sobrada; Nítido mantiene siempre la nitidez de la pantalla; Rápido es más suave, con sombras más pequeñas y el grano de película quieto, para tarjetas gráficas modestas y portátiles con batería. La línea de debajo del ajuste dice lo que está consiguiendo ahora mismo. Y elijas lo que elijas: mientras un juego o una película está en marcha delante de la estantería, la habitación solo se dibuja dos veces por segundo, así el juego tiene la tarjeta gráfica para él.
- **La tele y la pizarra.** Al cambiar lo que sale en la tele hay un golpe de nieve y el número de canal en pantalla, y la pizarra escribe lo que tienes en la mano trazo a trazo.
- **Ambientes y luces.** Salón, Nórdico, Acogedor, Cabaña, Japonés, Biblioteca, Loft, Videoclub, Gamer y Nave, con cuatro luces: cine, noche, tarde y día (Ajustes → Sala, o la H para probar el siguiente ambiente).
- **Tu idioma.** La estantería sigue el idioma de Playnite (por ahora español e inglés).

### Películas, música y EmuVR

- **Videoclub (Jellyfin).** Vincula tu servidor de Jellyfin en los ajustes de la extensión (Complementos → MyVLibrary → Vídeo (Jellyfin)) y tus películas y series aparecen en una sala nueva, como un videoclub: una estantería por biblioteca. Lo anterior a 1997 sale en VHS, hasta 2014 en DVD y después en Blu-ray, y cada película o temporada se puede cambiar. Una serie ocupa un solo lomo; al sacarla eliges la temporada y llega en una caja de cartón con seis cintas o en una caja de DVD/Blu-ray con bandeja abatible y cuatro discos a la vista. Con las flechas pasas a los capítulos siguientes y con el buscador vas directo a uno. Si lo dejaste a medias, eliges retomarlo o empezar de nuevo. La cinta va a un vídeo junto a la tele de tubo y el disco a un reproductor junto a la tele plana (genéricos, los del EmuVR estándar o cualquier `.ugc`), y se ve en el reproductor de Windows o en VLC. Al cerrar el reproductor vuelve sola a su caja. Si Jellyfin no está vinculado, la sala no aparece.
- **Tienda de discos (Navidrome).** Vincula tu servidor de Navidrome en los ajustes de la extensión (Música (Navidrome)) y aparece una tienda de discos con estanterías de álbumes, artistas, canciones y listas. Hasta 1972 sale en vinilo, hasta 1999 en casete y después en CD; las listas, en CD. Se cambia en cada disco o, para todos los álbumes, listas o canciones (o todo a la vez), en Ajustes → Música. Un álbum o una lista se pone entero en una cadena de los 90 con altavoces: tocadiscos arriba, CD con bandeja en medio y pletina abajo, con botones de reproducir y pausa, canción anterior y siguiente, volumen y parar y expulsar. Las canciones sueltas y las de cada artista van a una bolsa: una sola suena tal cual; varias se graban antes en el ordenador en un CD o un casete (a tu elección) que solo dura mientras suena. La música sigue sonando mientras recorres la biblioteca, con un pequeño reproductor en pantalla (la P la pausa desde la estantería). Opcionalmente, los vinilos y casetes se dan la vuelta a mitad. Si Navidrome no está vinculado, la tienda no aparece.
- **Tus consolas de EmuVR.** En Ajustes → EmuVR puedes elegir un archivo `.ugc` de EmuVR para cada sistema, y otro para la tele de tubo, la tele plana o el monitor. Al entrar en la sala de ese sistema, el modelo sustituye a la consola genérica y se mueve como lo animó su autor en EmuVR: la tapa o la bandeja se abre, la ranura se traga el disco, el cartucho se hunde en su ranura y el botón de encendido se hunde. El juego va donde está el socket del medio del modelo, en la dirección en que lo mueven sus animaciones; sin animaciones, por la salida del socket que esté libre (desde arriba, una ranura de lado…), y si la abertura es estrecha (una portátil, un UMD) el medio se hace más pequeño. Las consolas que trae el propio EmuVR (Nintendo 64, PlayStation, PlayStation 2, GameCube, NES, las tres Super Nintendo, el vídeo…) no son `.ugc`: **Leer carpeta de EmuVR** las lee de tu instalación de EmuVR y las ofrece en cada sistema. Si queda al revés, el botón ↻ lo gira. Los modelos se leen en tu equipo y se guardan en los datos de la extensión: la extensión no incluye ninguno y no se suben a ningún sitio. Los `.ugc` comprimidos con LZMA todavía no se pueden leer.
- **Biblioteca de modelos.** En Ajustes → EmuVR → Modelos de cada sistema, lee tu carpeta de `.ugc` una vez: cada archivo dice qué es (consola, caja, medio, pantalla o decoración) y para qué sistema, y aparece con su miniatura en una biblioteca con buscador. Para cada sistema eliges consola, **caja** y **medio**, y para las películas y la música, por formato (caja de VHS, DVD, Blu-ray, vinilo, casete, CD); **Asignar solo** rellena los huecos vacíos con lo que encaje. Las cajas de EmuVR son cajas de verdad: en la estantería se ven con su forma y tamaño reales y el lomo del juego, y en la mano el modelo lleva la carátula, la contraportada y el lomo del juego pintados en su sitio, y se abre con su propia animación. Un cartucho o disco de EmuVR lleva la etiqueta del juego y entra en las consolas de EmuVR por su enchufe, como en EmuVR. Dentro de una caja funciona igual que allí: el medio cuelga del enchufe del propio modelo y lo lleva lo que mueva su animación, abra la tapa 60° o 180°, o salga una bandeja. Si con la caja abierta no se ve, sale por el lado que la caja deja libre, y el manual va sobre la pieza interior donde quepa (una tapa lo lleva consigo) o detrás del medio. Los modelos con huesos (cajas plegables, figuras animadas) también se leen. La decoración también se elige desde la biblioteca, y los objetos animados se mueven solos. Los modelos solo se copian a este equipo cuando eliges uno; al reiniciar, elegir otro pide la carpeta otra vez, sin volver a leerla.
- **Decora las salas.** Cada sala de sistema puede tener sus cosas: figuras, la caja de la consola, otra consola de exposición, cualquier cosa que haya como `.ugc` de EmuVR y también cualquier modelo `.glb` (glTF binario, el formato 3D más común: lo exporta Blender y lo ofrecen casi todas las webs de modelos). En Ajustes → EmuVR → Decoración de la sala, añade un `.ugc` o un `.glb` (o una de las consolas que trae EmuVR, cuando ya hayas leído su carpeta) y aparece en la sala en la que estás. Un `.glb` entra iluminado como el resto de la sala, con su sombra y con su animación en bucle si la tiene; un archivo de un tamaño raro (una figura modelada con 12 m de alto) empieza con un palmo de alto, y uno comprimido (Draco, Meshopt) hay que exportarlo sin compresión. **Colocar** te deja arrastrar cada cosa a cualquier superficie plana (la alfombra, el mueble, encima de la tele, la mesa, otra cosa). Se puede girar, inclinar hacia delante o atrás y ladear, así que una figura puede quedar tumbada o una caja apoyada de lado, y siempre se queda apoyada en la superficie: la barra de arriba dice qué hace la rueda (Girar, Inclinar, Ladear; F cambia, Ctrl + rueda inclina y Alt + rueda ladea), Enderezar la pone de pie otra vez y Mayús + rueda cambia su tamaño. Con el teclado o el mando: flechas para moverla, Q / E (LB / RB) para girarla, inclinarla o ladearla, F (Y) cambia entre las tres, Z / C (LT / RT) para el tamaño, M (X) pasa a la siguiente, Supr la quita e Intro o Esc (A / B) terminan. Va en el diseño Salas por sistema; los archivos se guardan en este equipo, como los demás `.ugc`.

![El videoclub](docs/videoclub.jpg)

![El diseño de balda de pared](docs/estanteria.jpg)

## Instalar

Necesitas:

- Playnite 10.36 o posterior.
- Microsoft WebView2. Viene con Windows 10 y 11; si falta, la extensión te avisa.

Pasos:

1. Descarga el último `MyVLibrary_x_y_z.pext` de [Releases](../../releases). Para la última versión en desarrollo, abre la ejecución más reciente en la pestaña **Actions** y descarga el artefacto `MyVLibrary-pext`, que viene dentro de un .zip.
2. Haz doble clic en el `.pext` o arrástralo a la ventana de Playnite.
3. Reinicia Playnite cuando te lo pida.

**Actualizaciones.** Al arrancar Playnite, la extensión mira en GitHub si hay una versión más nueva y, si la hay, te la ofrece en una notificación de Playnite: haz clic en ella, se descarga el `.pext` y Playnite te pregunta si quieres instalarlo. También puedes mirarlo a mano en **Extensiones → MyVLibrary → Buscar actualizaciones**, y quitar el aviso en los ajustes de la extensión.

## Usar

**Modo escritorio**

Tienes tres formas de abrir la estantería:

- En la barra lateral, con el icono del disco.
- Desde el menú principal: **Extensiones → MyVLibrary → Abrir la estantería en una ventana**.
- Con clic derecho sobre un juego: **MyVLibrary → Ver en la estantería**. Abre la estantería justo en ese juego.

En la barra lateral, la estantería tapa los botones de ventana de Playnite, así que pone los suyos arriba a la derecha (minimizar, maximizar y cerrar). Arrastra la barra de arriba para mover la ventana y haz doble clic en ella para maximizarla.

**Modo pantalla completa**

- Se abre sola al arrancar Playnite. Se puede desactivar en los ajustes de la extensión.
- **LB + RB** a la vez la abren y la cierran.
- **B** en la estantería vuelve a Playnite.

**Controles**

La barra de abajo enseña siempre las teclas de lo que puedes hacer en ese momento.

| | Ratón | Teclado | Mando |
|---|---|---|---|
| Recorrer la balda | pasar por encima | ← → (↑ ↓ cambian de fila, o saltan más) | cruceta / stick |
| Sacar un juego | clic en la caja | Intro | A |
| Lomos o portadas | Lomos / Portadas de arriba | G | X |
| Cambiar de sistema (salas por sistema) | ‹ › junto al sistema | Q / E | LB / RB |
| Cambiar de estante | las pestañas de arriba | Z / C en salas por sistema, Q / E en los demás diseños | LT / RT en salas por sistema, LB / RB en los demás |
| Cambiar de página | «Siguiente», abajo | Re Pág / Av Pág (Z / C fuera de salas por sistema) | LT / RT fuera de salas por sistema |
| Filtrar (todos, instalados, favoritos, tus filtros de Playnite) | botón Filtro de arriba | F | Y |
| Buscar | el buscador de arriba | / | |
| Acercar la estantería | rueda (si está para acercar) | + / − / 0 | |
| Con un juego en la mano: anterior / siguiente | Anterior / Siguiente abajo | ← → (o Q / E) | cruceta izquierda y derecha, LB / RB |
| Girar la caja | clic en la caja, o arrastrarla | F | Y |
| Enseñar u ocultar la ficha | Ocultar en la ficha, o la pestaña de la derecha | I | Back / View |
| Jugar ya | Jugar en la ficha | P | |
| Quitar el precinto | arrastrar la lengüeta | Intro | A |
| Abrir la caja / meter el disco | Abrir la caja / Meter el disco | Intro | A |
| Leer el manual | clic en el manual | M | X |
| Devolverlo / volver | | Esc | B |
| Ruleta: entrar | botón Ruleta | R | Back / View |
| Ruleta: tirar / ir a por él | Tirar, clic en la rueda / Ir a por él | Espacio / Intro | Y / A |
| Ruleta: quitar ese y tirar otra vez | Quitar y tirar otra vez | X | X |
| Ruleta o caracola parlante | Ruleta / Caracola | Q / E | LB / RB |
| Caracola: tirar del cordón | arrastrar el cordón hacia abajo, o un clic | Espacio / Intro | Y / A |
| Ruleta: entre qué juegos | los botones de la izquierda | ↑ ↓ (entre qué) · ← → (cuál) | cruceta |
| Cadena: reproducir o pausa / anterior, siguiente / volumen / expulsar | sus botones | Espacio / ← → / ↑ ↓ / X | A / cruceta |
| Con música sonando, desde la estantería: pausa | el pequeño reproductor | P | |
| Encuadrar una imagen (Ajustar encuadre en la ficha) | arrastrar el recuadro, sus bordes o las líneas del lomo; la rueda acerca y aleja | flechas mover · Q / E otro borde · Z / C zoom · F girar · M otra cara · Intro guardar · Esc cancelar | cruceta · LB / RB · LT / RT · Y · X · A / B |
| Decorar una sala (Colocar) | arrastrar una cosa; la rueda la gira (con Ctrl inclina, con Alt ladea), Mayús + rueda cambia su tamaño | flechas mover · Q / E girar, inclinar o ladear · F cuál de las tres · Z / C tamaño · M siguiente · Supr quitar · Intro / Esc terminar | cruceta · LB / RB · Y · LT / RT · X · A / B |
| Cambiar de ambiente | Ajustes → Sala | H | |

**Ajustes de la estantería** (el botón Ajustes de arriba a la derecha, un panel con su propio buscador):

- **Estantería:** diseño (Salas por sistema, Balda de pared, Estanterías), cómo se agrupan los estantes, orden, cajas en la balda (Lomos, Portadas), vista de la estantería (Toda la sala, La estantería, Más cerca), zoom al pasar por encima, qué hace la rueda del ratón y qué mandos mueven la estantería (Los conocidos, Cualquier mando, No). Los volantes, las palancas de cambios y los pedales no la mueven nunca, y con un juego u otra ventana delante el mando se deja en paz.
- **Cajas:** lomos (Ilustrados, Lisos), esquinas de las cajas, formato en consolas, precinto (Preguntar, A mano, Quitar solo), banner de la plataforma (Elegir carpeta, Quitar, También en cartuchos y discos o Solo en la portada), banner de la tienda (Elegir carpeta, Quitar), imágenes de internet (región preferida, Rellenar lo que falte, Actualizar la base de datos) y la clave de SteamGridDB.
- **Al jugar:** qué pasa al sacar algo de la estantería (Fondo de estudio, En la habitación), si la ficha sale plegada o abierta y el tráiler (con sonido, sin sonido, no).
- **Sala:** ambiente y luz, sonido y volumen de los efectos, y el escaparate (a los cuántos minutos, o nunca).
- **Música:** el formato de álbumes, listas y canciones, en qué se graban tus mezclas, dar la vuelta a vinilos y casetes, volumen de la música.
- **EmuVR:** los modelos de cada sistema, la decoración de la sala en la que estás (`.ugc` o `.glb`), las consolas y pantallas `.ugc`, y Leer carpeta de EmuVR.
- **Gráficos:** Automático, Nítido o Rápido.

**Ajustes de la extensión** (Playnite → Complementos → MyVLibrary):

- **Estantería:** abrir la estantería al iniciar Playnite en pantalla completa, LB + RB para abrirla y cerrarla, poner también los juegos ocultos, mantener el disco dentro mientras el juego siga abierto, avisar cuando haya una versión nueva, herramientas de desarrollo (F12).
- **Vídeo (Jellyfin):** servidor, usuario, bibliotecas y reproductor (el de Windows o VLC).
- **Música (Navidrome):** servidor y usuario.

## Qué se guarda y dónde

- **En Playnite:** estado de juego, categorías, favorito, plataforma, puntuación de usuario (cada estrella son 20 puntos) y notas. Las imágenes de la caja que añadas desde la ficha o elijas de internet, cómo las encuadres y el PDF del manual van a la carpeta ExtraMetadata del juego.
- **En los datos de la extensión:** el precinto, el polvo y el formato que hayas elegido para cada caja; las preferencias de la estantería (ambiente, luz, orden, sistema, lomos o portadas, filtro, zoom, qué va en la ruleta, la clave de SteamGridDB); dónde están tus carpetas de banners (las imágenes se quedan allí); los `.ugc` que hayas elegido, la decoración de cada sala y las consolas leídas de la carpeta de EmuVR; el índice pequeño de la base de datos de LaunchBox y las listas de cajas de libretro (se guardan un mes); la lista de películas y series de Jellyfin con su token de acceso (nunca la contraseña); la lista de música de Navidrome con su contraseña cifrada para tu usuario de Windows (su API la pide en cada petición); una caché de carátulas reducidas y otra de las últimas canciones escuchadas (hasta 1 GB). Si nunca cambias el formato de un juego, usa el que le toca por su plataforma.
- **Lo que sale a internet:** solo lo que necesita cada búsqueda. La base de datos de LaunchBox y las listas de libretro se descargan y se buscan en tu ordenador; a Steam y a SteamGridDB se les pregunta por el nombre del juego (o por su número de Steam, si es un juego de Steam), y SteamGridDB recibe además tu clave. Las imágenes solo se descargan de los servidores de esos sitios, y solo se guardan cuando eliges una.

## Desarrollo

```
MyVLibrary/
├─ web/          la estantería (three.js), por piezas en web/src
│  └─ build.mjs  las junta en web/dist (para la extensión) o web/dist-demo (demo para el navegador)
├─ extension/    la extensión de Playnite (C#, .NET Framework 4.6.2, WebView2)
├─ docs/         las imágenes del README (docs/en, las de la versión en inglés)
└─ .github/workflows/build.yml   compila todo y empaqueta el .pext
```

**La estantería en el navegador**

```
cd web
npm install
node build.mjs --target=demo   # web/dist-demo/index.html, con juegos de muestra
node build.mjs                 # web/dist/, lo que lleva la extensión
```

- Abre `web/dist/index.html` desde un servidor estático (por ejemplo `npx serve web`) para ver la biblioteca de muestra.
- Añade `?mock` al final de la dirección y la página hace como si estuviera dentro de Playnite. Así se prueba el camino real: carátulas, colores sacados de la carátula, arrancar y cerrar un juego, filtros guardados, los botones de la ficha y los cambios que se devuelven. Con `?mock&running=<id>` la estantería se abre con ese juego ya en marcha, y con `?mock&real` los juegos de mentira cuentan como reales, para probar las imágenes de la caja, su encuadre y la ventana de imágenes de internet (con resultados inventados de cada sitio; la clave de SteamGridDB `mal` hace de una que no se acepta).

**La extensión**

- Se compila con `dotnet build extension/MyVLibrary.csproj -c Release`, en Windows, después de construir la parte web.
- GitHub Actions lo hace en cada cambio y guarda el `.pext` como artefacto.
- Si subes una etiqueta `v*` (por ejemplo `v0.9.0`), además publica una versión, que es lo que ofrece el aviso de actualización.
- **Versión.** Está en `extension/extension.yaml` (y repetida en `web/package.json`). La DLL y la estantería la toman de ahí; se ve al final de Ajustes. Cada PR que toque `extension/` o `web/` tiene que subirla: si no, la comprobación de GitHub Actions falla. Solo números y puntos (como `0.9.0`): Playnite rechaza cualquier otra cosa, como `0.7.1-hotfix`, con «The extension is not packaged properly». La etiqueta de una versión tiene que ser exactamente `v` más la versión (`v0.9.0`).

**Cómo se hablan las dos partes**

- La extensión sirve la carpeta `web` en `https://app.myvlibrary/`, las carátulas en `https://media.myvlibrary/cover/{id}?w=…` (reducidas y en caché) y la carpeta ExtraMetadata (logos, tráileres, imágenes de las cajas) en `https://extra.myvlibrary/`.
- La página y la extensión se mandan mensajes JSON con `chrome.webview.postMessage`.
- La página pide: `ready`, `detail`, `start`, `update`, `openUrl`, `close`, `fetch`, `createStatus`, `createCategory`, `release`, `game`, `install`, `uninstall`, `folder`, `reveal`, `markOn`, `markOff`, `setArt`, `setFit`, `manual`, `lb` (las imágenes de internet) y `window`, además de los `jf…` y `nd…` de Jellyfin y Navidrome.
- La extensión responde con `library`, `games`, `removed`, `lists`, `detail`, `started`, `tracking`, `stopped`, `cancelled`, `notInstalled`, `failed`, `activated`, `fetched`, `pad`, `focus`, `notice`, `lb` y `winState`, además de los de vídeo y música.
- Las imágenes de internet las busca la extensión (`LaunchBoxDb.cs`, `ArtSources.cs`, `LaunchBoxGlue.cs`), no la página, y una imagen solo se guarda si viene de una dirección permitida (los servidores de LaunchBox, Steam, SteamGridDB y libretro).

## Agradecimientos

La luz de cine, el fondo de estudio y la forma en que la caja se abre y se cierra están inspirados en el vídeo «CD Shelf» que se compartió en r/spicetify y en el [cd-case](https://github.com/annnguyentt/vibe-coding/tree/main/cd-case) de Ann Nguyen. Las imágenes de internet vienen de la [base de datos de juegos de LaunchBox](https://gamesdb.launchbox-app.com/), la tienda de Steam, [SteamGridDB](https://www.steamgriddb.com/) y las [miniaturas de libretro](https://thumbnails.libretro.com/).

## Licencia

GPL-3.0. Los manuales de verdad se leen con [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0, su licencia va con él en `web/vendor`). Los juegos de la demo son inventados, y la consola, el PC, las teles, el monitor, la ruleta y la caracola parlante son diseños originales. Los modelos de EmuVR, incluidos los que trae EmuVR, son de sus autores: la extensión no incluye ni distribuye ninguno. Las imágenes encontradas en internet son de sus autores y solo se descargan a tu equipo cuando eliges una.
