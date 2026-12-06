// utils/erros.js

// Erro "esperado" (regra de negócio / dado inválido): vira 400, 404 ou 409.
// Qualquer outro erro (banco fora do ar, bug) continua sendo 500.
class ErroNegocio extends Error {
    constructor(mensagem, status = 400) {
        super(mensagem);
        this.name = 'ErroNegocio';
        this.status = status;
    }
}

function responderErro(res, erro, contexto) {
    if (erro instanceof ErroNegocio) {
        return res.status(erro.status).json({ erro: erro.message });
    }

    console.error(`${contexto}:`, erro);
    return res.status(500).json({ erro: 'Erro interno do servidor' });
}

// Converte o id vindo da URL/body em inteiro positivo, ou null se for inválido
function parseId(valor) {
    const numero = Number(valor);
    return Number.isInteger(numero) && numero > 0 ? numero : null;
}

export { ErroNegocio, responderErro, parseId };