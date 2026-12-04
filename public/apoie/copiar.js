// Same code the QR carries, for whoever is reading the page on the phone that would pay
const code = '00020101021126580014br.gov.bcb.pix01360f2a3926-e605-47b7-b398-3a9b2dba66375204000053039865802BR5923LEONAM CANDIDO DA SILVA6013FERRAZ DE VAS62070503***6304DBB9';
const notice = document.querySelector('#aviso');

document.querySelector('#copiar').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(code);
    notice.textContent = 'Código copiado. Abra o banco e escolha Pix Copia e Cola.';
  } catch {
    notice.textContent = 'Não deu para copiar neste navegador. Use o QR Code em outro aparelho.';
  }
});
