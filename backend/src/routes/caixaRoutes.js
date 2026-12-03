// routes/caixaRoutes.js
import { Router } from 'express'
import * as caixaController from '../controllers/caixaController.js'
import { autenticar, autorizar } from '../middlewares/authMiddleware.js'

const router = Router()
router.use(autenticar)

router.get('aberto', autorizar('Auxiliar Financeiro'), caixaController.buscarCaixaAberto)
router.get('/:id', caixaController.buscarCaixaPorId)//ok
router.get('/', autorizar('Auxiliar Financeiro'), caixaController.listarCaixas)//ok
router.get('/:id/movimentacoe', autorizar('Auxiliar Financeiro'), caixaController.listarMovimentacoesPorCaixa)
router.post('/abrir', autorizar('Auxiliar Financeiro'), caixaController.abrirCaixa)//ok
router.post('/movimentacao', autorizar('Auxiliar Financeiro'), caixaController.registrarMovimentacao)
router.get('/:id/saldo', autorizar('Auxiliar Financeiro'), caixaController.calcularSaldoCaixa);//ok
router.put('/:id/fechar', autorizar('Auxiliar Financeiro'), caixaController.fecharCaixa)//ok

export default router