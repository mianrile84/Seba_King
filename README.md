<p align="center">
  <img src="renderer/img/duo.webp" alt="Seba y King" width="240">
</p>

<h1 align="center">SEBA &amp; KING <sub><i>reproductor</i></sub></h1>

<p align="center"><b>Música, video y radio, con dos hámsters en el sofá.</b><br>
Complemento independiente de Corto Suite · un producto de the empire</p>

> **Código abierto.** El código está bajo AGPL-3.0; los personajes y las ilustraciones, bajo CC BY 4.0
> (libres, mencionando al autor). Ver [LICENCIA.md](LICENCIA.md).

---

## Descargar

**[Descargar Seba y King para Windows](https://github.com/mianrile84/Seba_King/releases/latest/download/Instalar-Seba-y-King-Windows.exe)** · gratis y de código abierto · versión 1.5.1.
Próximamente: macOS y Linux.

Cada versión trae `SHA256.txt` con la huella del instalador. Para comprobarla en PowerShell:
`Get-FileHash .\Instalar-Seba-y-King-Windows.exe`.

### Si Windows muestra «Windows protegió su PC»

Pasa con los programas nuevos que aún no tienen firma de código. Toca **Más información** y luego
**Ejecutar de todas formas**. La política de firma está en [FIRMA-DE-CODIGO.md](FIRMA-DE-CODIGO.md).

## Qué es

Seba y King es un reproductor de música, video y radio para Windows. Reproduce prácticamente cualquier
formato, ordena tu biblioteca, muestra letras sincronizadas, transmite al televisor y, al minimizarlo,
se queda flotando como una escena con Seba y King viendo la tele o escuchando el radio.
Todo pasa en el equipo; las búsquedas en internet (portadas, letras, radio) se pueden apagar.

Funciona solo o como complemento de **Corto Suite**: si la suite está instalada, aparece en su barra flotante.
Seba toca el shamisen y King el shakuhachi.

## Qué hace (versión 1.5)

| Área | Funciones |
|---|---|
| **Reproducción** | Música y video con cambio automático; formatos difíciles (WMA, AIFF, APE, MKV, HEVC, AVI…) con FFmpeg; pistas de audio, subtítulos internos y externos, capítulos; velocidad, bucle A-B, imagen en imagen; retoma donde quedó |
| **Música** | Letras sincronizadas, portadas, ecualizador de 10 bandas con 13 estilos, sin huecos y fundido, ReplayGain, editor de etiquetas |
| **Biblioteca** | Carpetas de música y de video por separado, buscador, álbumes en estante, serie en orden, canal de TV, listas inteligentes, historial |
| **Radio** | Emisoras predefinidas de Colombia e internacionales, buscador de emisoras, M3U y PLS |
| **Televisor** | Transmitir por DLNA o Chromecast en la red de la casa |
| **Ventana** | Tercio de pantalla, media pantalla, flotante, pantalla completa y la forma flotante con escena (tele o radio) |

## Cómo correrlo desde el código

1. Instala [Node.js](https://nodejs.org) 20 o superior.
2. En esta carpeta: `npm install`.
3. FFmpeg: descarga una compilación «win64-gpl-shared» de [BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds)
   y deja `ffmpeg.exe`, `ffprobe.exe` y sus DLL en `engines/`.
4. `npm start`.

La carpeta `instalador/` trae el ícono del programa, los íconos por tipo de archivo y las imágenes para la
barra de Corto Suite. El guion del instalador (NSIS) se publicará aquí más adelante.

## Integración con Corto Suite

`HKLM\Software\the empire\Corto Suite\Complementos\sebaking` y el manifiesto
`C:\ProgramData\the empire\Corto Suite\complementos\sebaking.json` (proceso `Seba y King.exe`, orden 10).

## Créditos

Un producto de **the empire** · concepto, personajes e ilustraciones: **Miguel Ángel Rincón León** (@mianrile) ·
desarrollo: **the empire Labs**. Componentes de terceros en [TERCEROS.md](TERCEROS.md).
