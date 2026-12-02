# VistorUAI

App web (PWA) para vistoria de imóveis e terrenos: cada foto recebe, gravados **na própria imagem**, o endereço (rua, nº, bairro, cidade), as coordenadas com a precisão, a data/hora e o imóvel.

- GPS do celular no momento da foto (Geolocation API).
- Nome da rua pelo OpenStreetMap (Nominatim), que recebe só as coordenadas. Sem internet, guarda as coordenadas e preenche o endereço quando a internet voltar.
- A localização também vai nos dados internos do JPG (EXIF GPS), lida por Google Earth, Windows, Google Fotos.
- Fotos e dados só no aparelho (IndexedDB). Funciona offline depois da 1ª abertura.
- Exporta `.xlsx` (tabela Vistorias) e `.zip` com a planilha + `FOTOS/<imóvel>/`.

Endereço: https://gcyrbdk9nz-art.github.io/reembolso-uai/vistoria/
