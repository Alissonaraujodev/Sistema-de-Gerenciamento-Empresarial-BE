import pool from '../config/database.js'
import { ErroNegocio } from '../utils/erros.js'

import {
    buscarEbloquearCaixaNaTransacao,
    calcularSaldoCaixa
} from './caixaService.js'

const TIPOS = ['Entrada', 'Saida'];
const CATEGORIAS = ['Venda', 'Despesa', 'Suprimento', 'Outro'];

const centavos = valor => Math.round(Number(valor) * 100);

async function buscarMovimentacaoPorId(id) {
    const [rows] = await pool.query(
        `SELECT * FROM movimentacoes_caixa WHERE id = ?`,
        [id]
    );
    return rows[0]
}

async function listarMovimentacoesPorCaixa(caixa_id) {
    const [rows] = await pool.query(
        `SELECT * 
        FROM movimentacoes_caixa 
        WHERE caixa_id = ?
        ORDER BY data_movimentacao, id`,
        [caixa_id]
    );
    return rows
}

async function listarMovimentacoesPorFuncionario(funcionario_id) {
    const [rows] = await pool.query(
        `SELECT * 
        FROM movimentacoes_caixa 
        WHERE funcionario_id = ?
        ORDER BY data_movimentacao DESC, id DESC`,
        [funcionario_id]
    );
    return rows
}

async function listarMovimentacoesPorRecebimento(recebimento_id) {
    const [rows] = await pool.query(
        `SELECT *
         FROM movimentacoes_caixa
         WHERE recebimento_id = ?
         ORDER BY data_movimentacao, id`,
        [recebimento_id]
    );
    return rows
}

async function buscarMovimentacaoDeVendaPorRecebimentoNaTransacao(conexao, recebimento_id) {
    const [rows] = await conexao.query(
        `SELECT id, caixa_id, valor
         FROM movimentacoes_caixa
         WHERE recebimento_id = ?
           AND tipo = 'Entrada'
           AND categoria = 'Venda'
         LIMIT 1`,
        [recebimento_id]
    );
    return rows[0];
}

async function registrarMovimentacaoNaTransacao(conexao, dados) {
     const { caixa_id, recebimento_id = null, funcionario_id, tipo, categoria, descricao = null, valor } = dados

     if (
        !caixa_id ||
        !funcionario_id ||
        !TIPOS.includes(tipo) ||
        !CATEGORIAS.includes(categoria) ||
        !Number.isFinite(Number(valor)) ||
        Number(valor) <= 0
    ) {
        throw new ErroNegocio('Dados da movimentação inválidos');
    }

    if (categoria === 'Venda' && !recebimento_id) {
        throw new ErroNegocio('Movimentação de venda deve estar ligada a um recebimento');
    }

    // Bloqueia o caixa para o saldo não mudar entre a conferência e o INSERT
    const caixa = await buscarEbloquearCaixaNaTransacao(conexao, caixa_id);

    if (!caixa) {
        throw new ErroNegocio('Caixa não encontrado', 404);
    }

    if (caixa.status !== 'Aberto') {
        throw new ErroNegocio('Não é possível movimentar um caixa fechado', 409);
    }

    if (tipo === 'Saida') {
        const { saldo } = await calcularSaldoCaixa(caixa_id, conexao);

        if (centavos(valor) > centavos(saldo)) {
            throw new ErroNegocio('Saldo insuficiente no caixa para esta saída', 409);
        }
    }

     const [result] = await pool.query(
        `INSERT INTO movimentacoes_caixa 
            (caixa_id, recebimento_id, funcionario_id, tipo, categoria, descricao, valor)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [caixa_id, recebimento_id, funcionario_id, tipo, categoria, descricao, valor]
     )

     return {
        id: result.insertId,
        caixa_id,
        recebimento_id,
        funcionario_id,
        tipo,
        categoria,
        descricao,
        valor
    };
}

async function registrarMovimentacao(dados) {
    const conexao = await pool.getConnection();

    try {
        await conexao.beginTransaction();

        const movimentacao = await registrarMovimentacaoNaTransacao(conexao, dados);

        await conexao.commit();

        return movimentacao;

    } catch (erro) {
        await conexao.rollback();
        throw erro;

    } finally {
        conexao.release();
    }
}

export{
    buscarMovimentacaoPorId,
    listarMovimentacoesPorCaixa,
    listarMovimentacoesPorFuncionario,
    listarMovimentacoesPorRecebimento,
    buscarMovimentacaoDeVendaPorRecebimentoNaTransacao,
    registrarMovimentacaoNaTransacao,
    registrarMovimentacao
}