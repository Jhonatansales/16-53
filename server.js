import express from 'express';
import cors from 'cors';
import { MercadoPagoConfig, Payment } from 'mercadopago';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Configure MercadoPago
let client;
if (process.env.MP_ACCESS_TOKEN && process.env.MP_ACCESS_TOKEN !== 'your_mercadopago_access_token_here') {
  client = new MercadoPagoConfig({
    accessToken: process.env.MP_ACCESS_TOKEN,
  });
} else {
  console.warn('⚠️  MP_ACCESS_TOKEN não configurado. Funcionalidades de pagamento não estarão disponíveis.');
}

app.use(cors());
app.use(express.json());

// Root route for testing
app.get('/', (req, res) => {
  res.json({ 
    message: 'MercadoPago Payment Server is running!',
    status: 'OK',
    port: PORT 
  });
});

// Process card payment
app.post('/process_payment', async (req, res) => {
  if (!client) {
    return res.status(500).json({ error: 'MercadoPago não configurado. Verifique o token de acesso.' });
  }

  const { token, issuer_id, payment_method_id, transaction_amount, installments, payer } = req.body;

  try {
    const payment = new Payment(client);
    
    const paymentData = {
      transaction_amount: Number(transaction_amount),
      token: token,
      description: 'Venda de Formas de Silicone Utilar',
      installments: Number(installments),
      payment_method_id: payment_method_id,
      issuer_id: issuer_id,
      payer: {
        email: payer.email,
        identification: {
          type: payer.identification.type,
          number: payer.identification.number,
        },
      },
    };

    const result = await payment.create({ body: paymentData });

    res.status(201).json({
      id: result.id,
      status: result.status,
      detail: result.status_detail,
    });
  } catch (error) {
    console.error('Erro ao processar pagamento:', error);
    res.status(500).json({ error: error.message });
  }
});

// Create PIX payment
app.post('/create_pix_payment', async (req, res) => {
  if (!client) {
    return res.status(500).json({ error: 'MercadoPago não configurado. Verifique o token de acesso.' });
  }

  const { amount, email, name, cpf } = req.body;

  try {
    const payment = new Payment(client);
    
    const paymentData = {
      transaction_amount: Number(amount),
      description: 'Venda de Formas de Silicone Utilar',
      payment_method_id: 'pix',
      payer: {
        first_name: name.split(' ')[0],
        last_name: name.split(' ').slice(1).join(' ') || name.split(' ')[0],
        email: email,
        identification: {
          type: "CPF",
          number: cpf.replace(/\D/g, ''), // Remove formatação do CPF
        },
      },
    };

    const result = await payment.create({ body: paymentData });
    
    if (result.point_of_interaction && result.point_of_interaction.transaction_data) {
      const pixData = result.point_of_interaction.transaction_data;
      
      res.status(201).json({
        id: result.id,
        qr_code_base64: pixData.qr_code_base64,
        qr_code: pixData.qr_code,
        ticket_url: pixData.ticket_url,
      });
    } else {
      throw new Error('Dados do PIX não encontrados na resposta');
    }

  } catch (error) {
    console.error('Erro ao criar pagamento PIX:', error);
    res.status(500).json({ error: error.message });
  }
});

// Rota para calcular frete com Melhor Envio
app.post('/calculate-shipping', async (req, res) => {
  const { cep, product } = req.body;
  
  console.log('🔄 Calculando frete para:', { cep, productId: product.id });

  if (!cep || !product) {
    return res.status(400).json({ error: 'CEP e dados do produto são obrigatórios.' });
  }

  // CEP de origem (substitua pelo seu CEP)
  const SELLER_CEP = '01001000';

  // Dados do pacote no formato correto da API Melhor Envio
  const packageData = {
    from: {
      postal_code: SELLER_CEP
    },
    to: {
      postal_code: cep.replace(/\D/g, '')
    },
    products: [
      {
        id: product.id,
        width: 15,
        height: 5,
        length: 20,
        weight: 0.3,
        insurance_value: product.price,
        quantity: 1
      }
    ]
  };

  try {
    // Check if MELHOR_ENVIO_TOKEN is available
    if (!process.env.MELHOR_ENVIO_TOKEN) {
      console.error('❌ MELHOR_ENVIO_TOKEN não encontrado no .env');
      return res.status(500).json({ error: 'Token de autenticação não configurado.' });
    }

    console.log('📦 Dados do pacote:', JSON.stringify(packageData, null, 2));

    const response = await fetch('https://www.melhorenvio.com.br/api/v2/me/shipment/calculate', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.MELHOR_ENVIO_TOKEN}`,
        'User-Agent': 'Utilar E-commerce (contato@utilar.com.br)'
      },
      body: JSON.stringify(packageData)
    });

    console.log('📡 Status da resposta:', response.status);

    // Check if response is ok before parsing JSON
    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Erro da API Melhor Envio (HTTP ' + response.status + '):', errorText);
      
      // Tentar parsear como JSON para obter detalhes do erro
      try {
        const errorData = JSON.parse(errorText);
        console.error('❌ Detalhes do erro:', errorData);
        return res.status(500).json({ 
          error: `Erro na API de frete: ${errorData.message || errorData.error || 'Tente novamente.'}` 
        });
      } catch (parseError) {
        return res.status(500).json({ error: 'Erro na API de frete. Tente novamente.' });
      }
    }

    let data;
    try {
      data = await response.json();
      console.log('📋 Resposta da API:', JSON.stringify(data, null, 2));
    } catch (jsonError) {
      console.error('❌ Erro ao parsear JSON da API Melhor Envio:', jsonError);
      return res.status(500).json({ error: 'Resposta inválida da API de frete.' });
    }

    // Verificar se há erros na resposta
    if (data.error || data.errors) {
      console.error('❌ Erro da API Melhor Envio:', data.error || data.errors);
      return res.status(500).json({ 
        error: data.message || data.error || 'Erro ao calcular o frete.' 
      });
    }

    // Verificar se data é um array
    if (!Array.isArray(data)) {
      console.error('❌ Resposta da API não é um array:', data);
      return res.status(500).json({ error: 'Formato de resposta inválido da API de frete.' });
    }

    // Filtra e formata as opções válidas
    const validOptions = data
      .filter(option => !option.error && option.price)
      .map(option => ({
        name: `${option.company?.name || 'Transportadora'} - ${option.name || 'Serviço'}`,
        delivery_time: option.delivery_time || 0,
        price: parseFloat(option.price) || 0
      }));

    if (validOptions.length === 0) {
      console.error('❌ Nenhuma opção de frete válida encontrada');
      return res.status(500).json({ error: 'Nenhuma opção de frete disponível para este CEP.' });
    }

    console.log('✅ Opções de frete encontradas:', validOptions);
    res.status(200).json(validOptions);

  } catch (error) {
    console.error('❌ Erro ao conectar com Melhor Envio:', error);
    res.status(500).json({ error: `Erro interno ao calcular o frete: ${error.message}` });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});