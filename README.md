# Brazadas Solidarias Navideñas 2026

Página estática de la Fundación Educativa y Deportiva Bucor (Córdoba) para ver los metros nadados entre el lunes 14 y el sábado 19 de diciembre de 2026, en Argüello, Cerro, Deán Funes y Ruta 20.

No hay build, ni servidor propio, ni claves. Alcanza con `index.html`, el CSS y el JavaScript. Se puede abrir en el celular o proyectar en la sede.

La página ya lee el CSV público de la pestaña `Datos_landing`. Mientras el total sea 0, muestra «Arrancamos el lunes 14 de diciembre» y los días que todavía no tienen metros figuran como **Sin carga**.

Para ver cómo queda con números, abrí la misma página con `?demo=1`. Ahí aparece el cartel **Datos de ejemplo**. En la sede no uses ese parámetro.

## Verla en la compu

En la carpeta del proyecto:

```bash
python3 -m http.server 8000
```

Abrí http://127.0.0.1:8000/

La vista de muestra: http://127.0.0.1:8000/?demo=1

Hace falta un servidor para que el navegador pueda leer el CSV. Si abrís el archivo directo, la lectura del enlace publicado puede fallar.

Para comprobar el lector de CSV:

```bash
node ejemplo/probar.mjs
```

## Cómo está armada la hoja

Una pestaña llamada `Datos_landing`, con dos tablas.

Primera tabla:

| Sede | Metros_acumulados | Participantes | Promedio_por_participante | Ultima_actualizacion |
| --- | --- | --- | --- | --- |
| Argüello | | | | |
| Cerro | | | | |
| Deán Funes | | | | |
| Ruta 20 | | | | |
| Total general | | | | |

Después, una fila vacía.

Segunda tabla:

| Fecha | Sede | Metros_dia | Metros_acumulado |
| --- | --- | --- | --- |
| 2026-12-14 | Argüello | | |
| … | … | | |

Las fechas van del `2026-12-14` al `2026-12-19`, una fila por sede. Un día futuro, o un día pasado en el que las cuatro sedes están en 0, se muestra como sin carga. Un 0 al lado de metros de verdad se muestra como cero.

`ejemplo/datos_publicado.csv` es una copia del CSV publicado (hoy, todo en cero). `ejemplo/datos_landing.csv` son los números de la vista `?demo=1`. `ejemplo/datos_irregular.csv` prueba desorden, acentos y celdas en blanco.

## Publicar la pestaña como CSV

1. Abrí la hoja en Google Sheets.
2. Andá a **Archivo → Compartir → Publicar en la web**.
3. Elegí la pestaña **Datos_landing**.
4. Elegí el formato **Valores separados por comas (.csv)**. No elijas «Página web».
5. Publicá y copiá el enlace.

Tiene que ser el enlace de **publicar**, no el de compartir. Se parece a esto:

`https://docs.google.com/spreadsheets/d/e/..../pub?gid=0&single=true&output=csv`

## Dónde está la URL

En `js/app.js`, arriba, `CSV_URL` ya apunta al CSV publicado de `Datos_landing`. Es un enlace público de solo lectura, no una clave. Si republicás la hoja y cambia el enlace, reemplazá esa constante.

Los números de muestra no salen solos: hay que abrir la página con `?demo=1`.

Los números pueden llegar como `12000`, `12.000`, `261,4` o `"0,0"`. Si un número trae punto y coma, el último signo es el decimal. Si `Ultima_actualizacion` viene vacía, la página muestra la hora de la última lectura que funcionó, en hora de Córdoba.

## Por qué un solo CSV, sin `&range=`

El parámetro `&range=` publica un solo rectángulo, por ejemplo `A1:E6`. Acá hay dos tablas en la misma pestaña. Con rangos harían falta dos enlaces y, si alguien inserta una fila, el rango fijo se corre.

Esta página no mira el número de fila. Busca la fila cuyo encabezado dice `Sede`, `Metros_acumulados` y `Participantes`, y la que dice `Fecha`, `Sede` y `Metros_dia`. Una fila vacía en el medio no molesta. Tampoco importa si las tablas bajan un par de filas, si sobran columnas, o si el encabezado dice «Metros acumulados» o «Última actualización».

Por eso se publica la pestaña entera, una sola vez, y hay una sola constante para pegar.

## La escala de la pileta

En el mismo archivo:

```javascript
const ESCALA_METROS = 150000;
```

Sirve solo para ubicar a los nadadores en el carril: avanzan según `metros / ESCALA_METROS` y no pasan del final. No es un objetivo del evento. Para cambiar la escala, reemplazá el número.

## Las dos vistas

Arriba hay un selector: **Barras** y **Pileta**. Las dos muestran el total general, los participantes y el promedio por participante de cada sede.

- **Barras:** metros acumulados, animados cuando llegan datos nuevos, y el detalle de cada día.
- **Pileta:** una pileta vista desde arriba, con un carril por sede. El nadador avanza según los metros de su sede. Debajo está el mismo detalle día por día.

La página abre en Pileta. También se puede abrir una vista directo, con `#barras` o `#pileta` al final de la dirección.

## Cómo se actualiza

Cada 2 minutos la página vuelve a leer el CSV. Le agrega la hora al enlace para que el navegador no reutilice una copia vieja. En la pantalla se ve la **última actualización** que figura en la hoja y la hora de la última consulta que funcionó.

Si esa lectura falla, se quedan los últimos números buenos y aparece un aviso chico. Esos números se guardan en el navegador: si se cierra la página y se vuelve a abrir sin conexión, igual se ve algo.

## Publicar en GitHub Pages

No hace falta compilar. Los archivos ya están en la raíz del repositorio.

1. Subí este repositorio a GitHub.
2. Entrá a **Settings → Pages**.
3. En **Build and deployment**, elegí **Deploy from a branch**.
4. En **Branch**, elegí `main` (o la rama donde estén estos archivos) y la carpeta **`/ (root)`**.
5. Guardá. En unos minutos GitHub muestra una dirección del estilo `https://usuario.github.io/nombre-del-repo/`.

Esa dirección se puede abrir en el celular o dejarla proyectada en la sede.

El archivo `.nojekyll` está para que GitHub Pages no pase el sitio por Jekyll.

## Notas

La página no tiene cuentas ni claves. El navegador lee el CSV público y lo dibuja. No manda esos datos a ningún otro lado.

Los textos usan Geist, cargada desde Google Fonts. El título es la imagen `marca/titulo.svg`.

Emoji de nadador: Noto Emoji de Google, licencia Apache 2.0. El aviso está en `img/LICENCIA-noto-emoji.txt` y el texto completo en http://www.apache.org/licenses/LICENSE-2.0.
