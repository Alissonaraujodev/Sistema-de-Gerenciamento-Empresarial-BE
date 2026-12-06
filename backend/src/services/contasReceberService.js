import pool from '../config/database.js'
import { ErroNegocio } from '../utils/erros.js'
import { buscarTotalRecebidoPorContaNaTransacao } from './alocacoesRecebimentoService.js';

const centavos = valor => Math.round(Number(valor) * 100);
const MAX_PARCELAS = 60;

async function buscarContaReceberPorId(id) {
    const [rows] = await pool.query(
        `SELECT * FROM contas_receber WHERE id = ?`,
        [id]
    );
    return rows[0]
}

async function listarContasReceber() {
    const [rows] = await pool.query(
    'SELECT * FROM contas_receber ORDER BY id'
  )
  return rows
}

async function listarContasReceberPorCliente(cliente_id) {
    const [rows] = await pool.query(
        `SELECT * 
        FROM contas_receber 
        WHERE cliente_id = ? 
        ORDER BY pedido_id DESC`,
        [cliente_id]
    );
    return rows
}

async function listarContasAbertasPorCliente(cliente_id) {
    const [rows] = await pool.query(
        `SELECT *
        FROM contas_receber
        WHERE cliente_id = ?
        AND status IN ('Aberta', 'Parcial')
        ORDER BY data_vencimento ASC`,
        [cliente_id]
    );

    return rows
}

async function listarContasReceberPorPedido(pedido_id) {
    const [rows] = await pool.query(
        `SELECT * 
        FROM contas_receber 
        WHERE pedido_id = ? 
        ORDER BY data_vencimento ASC`,
        [pedido_id]
    );
    return rows
}

async function listarContasReceberEmAberto() {
    const [rows] = await pool.query(
        `SELECT * 
        FROM contas_receber 
        WHERE status IN ('Aberta', 'Parcial') 
        ORDER BY pedido_id DESC`
    );
    return rows
}

async function listarContasReceberVencidas() {
    const [rows] = await pool.query(
        `SELECT *
         FROM contas_receber
         WHERE data_vencimento < CURDATE()
         AND status IN ('Aberta', 'Parcial')
         ORDER BY data_vencimento ASC`
    );
    return rows
}

async function calcularSaldoDevedor(cliente_id) {
    const [rows] = await pool.query(
        `SELECT
            COALESCE(
                SUM(
                    GREATEST(
                        cr.valor_original - COALESCE(ar.total_alocado, 0),
                        0
                    )
                ),
                0
            ) AS saldo_devedor
         FROM contas_receber cr
         LEFT JOIN (
            SELECT
                a.conta_receber_id,
                SUM(a.valor_alocado) AS total_alocado
            FROM alocacoes_recebimento a
            INNER JOIN recebimentos r
                ON r.id = a.recebimento_id
            WHERE r.status = 'Confirmado'
            GROUP BY a.conta_receber_id
         ) ar ON ar.conta_receber_id = cr.id
         WHERE cr.cliente_id = ?
         AND cr.status <> 'Cancelada'`,
        [cliente_id]
    );

    return Number(rows[0].saldo_devedor);
}

async function atualizarStatusContaNaTransacao(conexao, id) {
    const contas = await buscarEbloquearContasNaTransacao(conexao, [id]);

    if (contas.length === 0) {
        throw new ErroNegocio('Conta a receber não encontrada', 404);
    }

    const conta = contas[0];

    if (conta.status === 'Cancelada') {
        throw new ErroNegocio('Não é possível atualizar uma conta cancelada', 409);
    }

    const original = centavos(conta.valor_original);
    const recebido = centavos(
        await buscarTotalRecebidoPorContaNaTransacao(conexao, id)
    );

    if (recebido > original) {
        throw new ErroNegocio('O total recebido ultrapassa o valor original da conta', 409);
    }

    let status;

    if (recebido === original) {
        status = 'Paga';
    } else if (recebido > 0) {
        status = 'Parcial';
    } else {
        status = 'Aberta';
    }

    await alterarStatusContaNaTransacao(conexao, id, status);

    return status;
}

async function atualizarStatusConta(id) {
    const conexao = await pool.getConnection();

    try {
        await conexao.beginTransaction();

        const status = await alterarStatusContaNaTransacao(conexao, id);

        await conexao.commit();

        return {
            mensagem: 'Status da conta atualizado com sucesso',
            conta_receber_id: id,
            status
        };

    } catch (erro) {
        await conexao.rollback();
        throw erro;

    } finally {
        conexao.release();
    }
}

function dataISOValida(texto) {
    if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
        return false;
    }
    const [ano, mes, dia] = texto.split('-').map(Number);
    return new Date(Date.UTC(ano, mes - 1, dia)).toISOString().slice(0, 10) === texto;
}

function adicionarMeses(dataISO, meses) {
    const [ano, mes, dia] = dataISO.split('-').map(Number);
    const alvo = new Date(Date.UTC(ano, mes - 1 + meses, 1));
    const ultimoDia = new Date(
        Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)
    ).getUTCDate();
    alvo.setUTCDate(Math.min(dia, ultimoDia));
    return alvo.toISOString().slice(0, 10);
}

async function criarContasReceberNaTransacao(conexao, dados) {
    const {
        pedido_id,
        cliente_id,
        valor_total,
        numero_parcelas = 1,
        primeiro_vencimento
    } = dados;

    // 1. Validações
    const totalCentavos = centavos(valor_total);

    if (
        !Number.isInteger(Number(pedido_id)) || Number(pedido_id) <= 0 ||
        !Number.isInteger(Number(cliente_id)) || Number(cliente_id) <= 0 ||
        !Number.isFinite(Number(valor_total)) || totalCentavos <= 0
    ) {
        throw new ErroNegocio('Dados das contas a receber inválidos');
    }

    const parcelas = Number(numero_parcelas);

    if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > MAX_PARCELAS) {
        throw new ErroNegocio(`Número de parcelas deve estar entre 1 e ${MAX_PARCELAS}`);
    }

    if (parcelas > totalCentavos) {
        throw new ErroNegocio('Valor total muito pequeno para essa quantidade de parcelas');
    }

    if (!dataISOValida(primeiro_vencimento)) {
        throw new ErroNegocio('Data do primeiro vencimento inválida (use AAAA-MM-DD)');
    }

    // 2. Não gerar duas vezes para o mesmo pedido
    const [existentes] = await conexao.query(
        `SELECT id
         FROM contas_receber
         WHERE pedido_id = ?
           AND status <> 'Cancelada'
         LIMIT 1`,
        [pedido_id]
    );

    if (existentes.length > 0) {
        throw new ErroNegocio('Já existem contas a receber para este pedido');
    }

    // 3. Dividir em centavos; a sobra vai para a primeira parcela
    //    (ex.: 100,00 em 3x -> 33,34 + 33,33 + 33,33)
    const base = Math.floor(totalCentavos / parcelas);
    const sobra = totalCentavos - base * parcelas;

    const criadas = [];

    for (let i = 0; i < parcelas; i++) {
        const valorParcela = (i === 0 ? base + sobra : base) / 100;
        const numero_parcela = i + 1;
        const data_vencimento = adicionarMeses(primeiro_vencimento, i);

        const [resultado] = await conexao.query(
            `INSERT INTO contas_receber (
                pedido_id,
                cliente_id,
                numero_parcela,
                valor_original,
                data_vencimento
            ) VALUES (?, ?, ?, ?, ?)`,
            [pedido_id, cliente_id, numero_parcela, valorParcela, data_vencimento]
        );

        criadas.push({
            id: resultado.insertId,
            pedido_id,
            cliente_id,
            numero_parcela,
            valor_original: valorParcela,
            data_vencimento,
            status: 'Aberta'
        });
    }

    return criadas;
}

async function cancelarContaReceber(id) {
    const conexao = await pool.getConnection();

    try {
        await conexao.beginTransaction();

        // 1. Buscar e bloquear a conta
        const contas = await buscarEbloquearContasNaTransacao(
            conexao,
            [id]
        );

        if (contas.length === 0) {
            throw new ErroNegocio('Conta a receber não encontrada', 404);
        }

        const conta = contas[0];

        if (conta.status === 'Cancelada') {
            throw new ErroNegocio('Esta conta já está cancelada', 409);
        }

        // 2. Verificar total recebido
        const totalRecebido = await buscarTotalRecebidoPorContaNaTransacao(conexao, id);

        if (totalRecebido > 0) {
            throw new ErroNegocio(
                'Não é possível cancelar uma conta que possui recebimentos confirmados', 409
            );
        }

        // 3. Cancelar conta
        await marcarContaComoCanceladaNaTransacao(conexao, id);

        await conexao.commit();

        return {
            mensagem: 'Conta a receber cancelada com sucesso',
            conta_receber_id: id,
            status: 'Cancelada'
        };

    } catch (erro) {
        await conexao.rollback();
        throw erro;

    } finally {
        conexao.release();
    }
}

async function buscarEbloquearContasNaTransacao(conexao, contasIds) {
    const [contas] = await conexao.query(
        `SELECT id, cliente_id, valor_original, status
         FROM contas_receber
         WHERE id IN (?)
         ORDER BY id
         FOR UPDATE`,
        [contasIds]
    );

    return contas;
}

async function marcarContaComoCanceladaNaTransacao(conexao, id) {
    const [resultado] = await conexao.query(
        `UPDATE contas_receber
         SET status = 'Cancelada'
         WHERE id = ?
           AND status <> 'Cancelada'`,
        [id]
    );

    if (resultado.affectedRows === 0) {
        throw new ErroNegocio('Não foi possível cancelar a conta', 409);
    }
}

async function alterarStatusContaNaTransacao(conexao, id, status) {
    await conexao.query(
        `UPDATE contas_receber
         SET status = ?
         WHERE id = ?`,
        [status, id]
    );
}

export {
    buscarContaReceberPorId,
    listarContasReceber,
    listarContasReceberPorCliente,
    listarContasAbertasPorCliente,
    listarContasReceberPorPedido,
    listarContasReceberEmAberto,
    listarContasReceberVencidas,
    calcularSaldoDevedor,
    atualizarStatusConta,
    atualizarStatusContaNaTransacao, 
    criarContasReceberNaTransacao,  
    cancelarContaReceber,
    buscarEbloquearContasNaTransacao,
    marcarContaComoCanceladaNaTransacao,
    alterarStatusContaNaTransacao
}