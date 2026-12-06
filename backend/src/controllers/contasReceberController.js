//controllers/contasReceberController.js

import * as contasReceberService from '../services/contasReceberService.js'
import * as alocacoesRecebimentoService from '../services/alocacoesRecebimentoService.js'
import { responderErro, parseId } from '../utils/erros.js'

async function listarContasReceber(req, res) {
    try {
        const contas = await contasReceberService.listarContasReceber()
        res.json(contas)
    } catch (error) {
        responderErro(res, error, 'Erro ao listar contas a receber')
    }
}

async function buscarContaReceberPorId(req, res) {
    try {
        const id = parseId(req.params.id)

        if (!id) {
            return res.status(400).json({ erro: 'ID da conta a receber inválido' })
        }

        const conta = await contasReceberService.buscarContaReceberPorId(id)

        if (!conta) {
            return res.status(404).json({ erro: 'Conta a receber não encontrada' })
        }

        res.json(conta)
    } catch (error) {
        responderErro(res, error, 'Erro ao buscar conta a receber')
    }
}

// Rota sugerida: GET /contas-receber/em-aberto  (Aberta + Parcial)
async function listarContasReceberEmAberto(req, res) {
    try {
        const contas = await contasReceberService.listarContasReceberEmAberto()
        res.json(contas)
    } catch (error) {
        responderErro(res, error, 'Erro ao listar contas em aberto')
    }
}

// Rota sugerida: GET /contas-receber/vencidas
async function listarContasReceberVencidas(req, res) {
    try {
        const contas = await contasReceberService.listarContasReceberVencidas()
        res.json(contas)
    } catch (error) {
        responderErro(res, error, 'Erro ao listar contas vencidas')
    }
}

// Rota sugerida: GET /clientes/:cliente_id/contas-receber
async function listarContasReceberPorCliente(req, res) {
    try {
        const cliente_id = parseId(req.params.cliente_id)

        if (!cliente_id) {
            return res.status(400).json({ erro: 'ID do cliente inválido' })
        }

        // Lista vazia é resposta válida (200 com []), não é "não encontrado"
        const contas = await contasReceberService.listarContasReceberPorCliente(cliente_id)
        res.json(contas)
    } catch (error) {
        responderErro(res, error, 'Erro ao listar contas do cliente')
    }
}

// Rota sugerida: GET /clientes/:cliente_id/contas-abertas
// Alimenta a tela de recebimento (onde se escolhe em quais contas alocar o pagamento)
async function listarContasAbertasPorCliente(req, res) {
    try {
        const cliente_id = parseId(req.params.cliente_id)

        if (!cliente_id) {
            return res.status(400).json({ erro: 'ID do cliente inválido' })
        }

        const contas = await contasReceberService.listarContasAbertasPorCliente(cliente_id)
        res.json(contas)
    } catch (error) {
        responderErro(res, error, 'Erro ao listar contas abertas do cliente')
    }
}

// Rota sugerida: GET /clientes/:cliente_id/saldo-devedor
async function calcularSaldoDevedor(req, res) {
    try {
        const cliente_id = parseId(req.params.cliente_id)

        if (!cliente_id) {
            return res.status(400).json({ erro: 'ID do cliente inválido' })
        }

        const saldo_devedor = await contasReceberService.calcularSaldoDevedor(cliente_id)
        res.json({ cliente_id, saldo_devedor })
    } catch (error) {
        responderErro(res, error, 'Erro ao calcular saldo devedor')
    }
}

// Rota sugerida: GET /pedidos/:pedido_id/contas-receber
async function listarContasReceberPorPedido(req, res) {
    try {
        const pedido_id = parseId(req.params.pedido_id)

        if (!pedido_id) {
            return res.status(400).json({ erro: 'ID do pedido inválido' })
        }

        const contas = await contasReceberService.listarContasReceberPorPedido(pedido_id)
        res.json(contas)
    } catch (error) {
        responderErro(res, error, 'Erro ao listar contas do pedido')
    }
}

// Rota sugerida: GET /contas-receber/:id/alocacoes  (histórico de pagamentos da conta)
async function listarAlocacoesPorConta(req, res) {
    try {
        const id = parseId(req.params.id)

        if (!id) {
            return res.status(400).json({ erro: 'ID da conta a receber inválido' })
        }

        const conta = await contasReceberService.buscarContaReceberPorId(id)

        if (!conta) {
            return res.status(404).json({ erro: 'Conta a receber não encontrada' })
        }

        const alocacoes = await alocacoesRecebimentoService.listarAlocacoesPorConta(id)
        res.json(alocacoes)
    } catch (error) {
        responderErro(res, error, 'Erro ao listar alocações da conta')
    }
}

// Rota sugerida: PATCH /contas-receber/:id/cancelar
// As regras (já cancelada, tem recebimento confirmado) ficam no service,
// que responde 404/409 por meio do ErroNegocio
async function cancelarContaReceber(req, res) {
    try {
        const id = parseId(req.params.id)

        if (!id) {
            return res.status(400).json({ erro: 'ID da conta a receber inválido' })
        }

        const conta = await contasReceberService.cancelarContaReceber(id)

        res.json({ message: 'Conta a receber cancelada com sucesso!', conta })
    } catch (error) {
        responderErro(res, error, 'Erro ao cancelar conta a receber')
    }
}

export {
    listarContasReceber,
    buscarContaReceberPorId,
    listarContasReceberEmAberto,
    listarContasReceberVencidas,
    listarContasReceberPorCliente,
    listarContasAbertasPorCliente,
    calcularSaldoDevedor,
    listarContasReceberPorPedido,
    listarAlocacoesPorConta,
    cancelarContaReceber
}