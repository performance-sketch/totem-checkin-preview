// Avisa o servidor em que etapa a pessoa está. É só informativo: se a rede falhar, o check-in segue normalmente.
const novo = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
let aparelho; try { aparelho = localStorage.getItem('vrAparelho'); if (!/^[a-z0-9]{8,32}$/.test(aparelho || '')) localStorage.setItem('vrAparelho', aparelho = novo()); } catch { aparelho = novo(); }

export function criarAndamento(api) {
  let atual = null, fila = Promise.resolve(), chave = '';
  const mandar = (d) => { fila = fila.then(() => api('andamento', { aparelho, ...d })).catch(() => {}); };
  setInterval(() => { if (atual) mandar(atual); }, 60_000); // ainda está aqui (o termo pode demorar)
  /** dados = null quando ninguém está usando o aparelho */
  return (dados) => {
    const k = JSON.stringify(dados); if (k === chave) return; chave = k;
    if (dados) mandar(dados); else if (atual) mandar({ ...atual, etapa: 'livre' });
    atual = dados && dados.etapa !== 'fim' ? dados : null;
  };
}
