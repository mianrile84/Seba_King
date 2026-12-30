# Política de firma de código de Seba y King

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

La firma de código gratuita la provee SignPath.io y el certificado lo emite SignPath Foundation (cuando el proyecto sea aprobado).

## Qué se firma

Solo el programa de Windows que se publica en [Releases](../../releases) de este repositorio: `Instalar-Seba-y-King-Windows.exe`.

Los componentes de terceros que vienen dentro (FFmpeg, Electron y los demás de [TERCEROS.md](TERCEROS.md)) conservan la firma o la ausencia de firma de sus autores.
No se presentan como código de Seba y King.

## Cómo se arma

Para firmar con SignPath Foundation, el instalador debe compilarse con GitHub Actions desde el código público
de este repositorio. Los guiones de compilación del instalador se publicarán aquí antes de pedir la firma.
Mientras tanto, el instalador de la versión 1.5.1 se publica tal como lo armó su autor.

## Personas y funciones

| Función | Quién |
|---|---|
| Autor y responsable del proyecto | Miguel Ángel Rincón León ([@mianrile84](https://github.com/mianrile84)) |
| Revisa los cambios | Miguel Ángel Rincón León ([@mianrile84](https://github.com/mianrile84)) |
| Aprueba cada firma | Miguel Ángel Rincón León ([@mianrile84](https://github.com/mianrile84)) |

Todas las cuentas usan verificación en dos pasos en GitHub y en SignPath.

## Privacidad

Seba y King no tiene cuentas ni recoge datos de uso. Solo consulta servicios gratuitos de portadas y letras si «Buscar en internet» está encendido en Ajustes, y esa opción se puede apagar.

## Mientras la firma queda activa

El instalador se publica sin firmar y con su huella SHA-256 en `SHA256.txt`, para que cualquiera pueda comprobar que es el original.
