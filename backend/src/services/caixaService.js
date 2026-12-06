//service/caixaService.js
import pool from '../config/database.js'
import { ErroNegocio } from '../utils/erros.js'

const centavos = valor => Math.round(Number(valor) * 100);

const valorMonetarioValido = valor =>
    valor !== null &&
    valor !== undefined &&
    valor !== '' &&
    Number.isFinite(Number(valor)) &&
    Number(valor) >= 0;

async function buscarCaixaPorId(id) {
    const [rows] = await pool.query(
        `SELECT * FROM caixa WHERE id = ?`,
        [id]
    );
    return rows[0]
}

async function listarCaixas() {
    const [rows] = await pool.query(
    'SELECT * FROM caixa ORDER BY data_abertura DESC'
  )
  return rows
}

async function buscarCaixaAberto() {
    const [rows] = await pool.query(
        `SELECT * FROM caixa WHERE status = 'Aberto' ORDER BY id LIMIT 1`
    );
    return rows[0]
}

async function verificarCaixaAberto() {
    return Boolean(await buscarCaixaAberto());
}

async function buscarEbloquearCaixaNaTransacao(conexao, id) {
    const [rows] = await conexao.query(
        `SELECT id, valor_inicial, status
         FROM caixa
         WHERE id = ?
         FOR UPDATE`,
        [id]
    );
    return rows[0];
}

async function buscarEbloquearCaixaAbertoNaTransacao(conexao) {
    const [rows] = await conexao.query(
        `SELECT id, valor_inicial, status
         FROM caixa
         WHERE status = 'Aberto'
         ORDER BY id
         LIMIT 1
         FOR UPDATE`
    );
    return rows[0];
}

async function abrirCaixa(dados) {
    const { valor_inicial = 0, funcionario_abertura_id } = dados;

    if (!funcionario_abertura_id || !valorMonetarioValido(valor_inicial)) {
        throw new ErroNegocio('Dados de abertura do caixa inválidos');
    }

    if (await verificarCaixaAberto()) {
        throw new ErroNegocio('Já existe um caixa aberto', 409);
    }

    try{
        const [result] = await pool.query(
            `INSERT INTO caixa (valor_inicial, funcionario_abertura_id, status) VALUES (?, ?, 'Aberto')`,
            [valor_inicial, funcionario_abertura_id]
        );

        return buscarCaixaPorId(result.insertId)
    }catch(erro){
        if (erro.code === 'ER_DUP_ENTRY') {
            throw new ErroNegocio('Já existe um caixa aberto', 409);
        }
        throw erro;
    }
}

async function calcularTotaisCaixa(caixa_id, conexao = pool) {
    const [rows] = await conexao.query(
        `SELECT 
            COALESCE
                (SUM(CASE WHEN tipo = 'Entrada' THEN valor ELSE 0 END), 0
            ) AS total_entradas,
            COALESCE(
                SUM(CASE WHEN tipo = 'Saida' THEN valor ELSE 0 END), 0
            ) AS total_saidas
        FROM movimentacoes_caixa 
        WHERE caixa_id = ?`, 
        [caixa_id]
    )
    return{
        total_entradas: Number(rows[0].total_entradas),
        total_saidas: Number(rows[0].total_saidas)
    }
}

async function calcularSaldoCaixa(caixa_id, conexao = pool) {
    const [caixas] = await conexao.query(
        `SELECT valor_inicial FROM caixa WHERE id = ?`,
        [caixa_id]
    );

    if (caixas.length === 0) {
        throw new ErroNegocio('Caixa não encontrado', 404);
    }

    const { total_entradas, total_saidas } = await calcularTotaisCaixa(
        caixa_id,
        conexao
    );

    const valor_inicial = Number(caixas[0].valor_inicial);

    const saldo =
        (centavos(valor_inicial) +
            centavos(total_entradas) -
            centavos(total_saidas)) / 100;

    return { valor_inicial, total_entradas, total_saidas, saldo };
}

async function fecharCaixa(dados) {
    const { caixa_id, valor_fechamento, funcionario_fechamento_id } = dados
    
    if (
        !caixa_id ||
        !funcionario_fechamento_id ||
        !valorMonetarioValido(valor_fechamento)
    ) {
        throw new ErroNegocio('Dados de fechamento do caixa inválidos');
    }

    const conexao = await pool.getConnection();

    try {
        await conexao.beginTransaction();

        // 1. Bloquear o caixa: nenhuma movimentação nova entra enquanto fechamos
        const caixa = await buscarEbloquearCaixaNaTransacao(conexao, caixa_id);

        if (!caixa) {
            throw new ErroNegocio('Caixa não encontrado', 404);
        }

        if (caixa.status !== 'Aberto') {
            throw new ErroNegocio('Este caixa já está fechado', 409);
        }

        // 2. O valor esperado é calculado AQUI, nunca recebido do cliente
        const { saldo: valor_fechamento_esperado } = await calcularSaldoCaixa(
            caixa_id,
            conexao
        );
    
        await conexao.query(
            `UPDATE caixa 
            SET data_fechamento = NOW(), 
                funcionario_fechamento_id = ?,
                valor_fechamento_esperado = ?,
                valor_fechamento = ?, 
                status = 'Fechado'
            WHERE id = ? AND status = 'Aberto'`, 
            [funcionario_fechamento_id, valor_fechamento_esperado, valor_fechamento, caixa_id]
        )
         await conexao.commit();

        const diferenca =
            (centavos(valor_fechamento) - centavos(valor_fechamento_esperado)) / 100;

        return {
            caixa: await buscarCaixaPorId(caixa_id),
            valor_fechamento_esperado,
            diferenca
        };

    } catch (erro) {
        await conexao.rollback();
        throw erro;

    } finally {
        conexao.release();
    }
    
}

export {
    buscarCaixaPorId,
    listarCaixas,
    buscarCaixaAberto,
    verificarCaixaAberto,
    buscarEbloquearCaixaNaTransacao,
    buscarEbloquearCaixaAbertoNaTransacao,
    abrirCaixa,
    calcularTotaisCaixa,
    calcularSaldoCaixa,
    fecharCaixa
}