import React, { useState, useEffect } from 'react';
import { ArrowLeft, CreditCard, QrCode, User, Mail, FileText } from 'lucide-react';
import { useCart } from '../hooks/useCart';

declare global {
  interface Window {
    MercadoPago: any;
    cardPaymentBrickController: any;
  }
}

interface CheckoutProps {
  onBack: () => void;
}

export default function Checkout({ onBack }: CheckoutProps) {
  const { cart, clearCart } = useCart();
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'pix' | null>(null);
  const [pixData, setPixData] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [customerData, setCustomerData] = useState({
    name: '',
    email: '',
    cpf: ''
  });

  // Check if cart is empty
  if (cart.total === 0) {
    return (
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-4xl mx-auto px-4">
          <div className="bg-white rounded-xl shadow-lg p-8 text-center">
            <h1 className="text-3xl font-bold text-gray-800 mb-4">Carrinho Vazio</h1>
            <p className="text-gray-600 mb-8">
              Seu carrinho está vazio. Adicione alguns produtos antes de finalizar a compra.
            </p>
            <button
              onClick={onBack}
              className="bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-8 rounded-lg transition-colors duration-200"
            >
              Voltar às Compras
            </button>
          </div>
        </div>
      </div>
    );
  }

  useEffect(() => {
    // Initialize MercadoPago when component mounts
    if (typeof window !== 'undefined' && window.MercadoPago && !window.mp) {
      window.mp = new window.MercadoPago('TEST-fc2382bf-30e5-40e6-b2a5-872f97cec234');
      window.bricksBuilder = window.mp.bricks();
    }
  }, []);

  useEffect(() => {
    // Check PIX payment status periodically
    if (pixData && pixData.id && typeof pixData.id === 'string' && pixData.id.startsWith('pix_')) {
      const interval = setInterval(async () => {
        try {
          // In a real implementation, you would check the payment status
          // For demo purposes, we'll simulate a successful payment after 30 seconds
          console.log('Checking PIX payment status...');
        } catch (error) {
          console.error('Error checking payment status:', error);
        }
      }, 5000);

      return () => clearInterval(interval);
    }
  }, [pixData]);

  const renderCardPayment = async () => {
    if (!window.bricksBuilder) {
      console.error('MercadoPago bricks not initialized');
      return;
    }

    try {
      const settings = {
        initialization: {
          amount: cart.total,
        },
        callbacks: {
          onReady: () => {
            console.log('Card payment brick ready');
          },
          onError: (error: any) => {
            console.error('Card payment error:', error);
            alert('Erro ao carregar o formulário de pagamento');
          },
          onSubmit: async (formData: any) => {
            setIsProcessing(true);
            return new Promise((resolve, reject) => {
              // Add customer data to form data
              const paymentData = {
                ...formData,
                transaction_amount: cart.total,
                payer: {
                  ...formData.payer,
                  email: customerData.email,
                  first_name: customerData.name,
                  identification: {
                    type: 'CPF',
                    number: customerData.cpf.replace(/\D/g, ''),
                  },
                },
              };

              fetch('/process_payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(paymentData),
              })
                .then(response => response.json())
                .then(data => {
                  setIsProcessing(false);
                  if (data.status === 'approved') {
                    alert('Pagamento aprovado! Obrigado pela compra.');
                    clearCart();
                    onBack();
                  } else if (data.status === 'pending') {
                    alert('Pagamento pendente. Aguarde a confirmação.');
                  } else {
                    alert('Pagamento rejeitado. Tente novamente.');
                  }
                  resolve(data);
                })
                .catch(error => {
                  setIsProcessing(false);
                  console.error('Payment error:', error);
                  alert('Erro ao processar pagamento. Tente novamente.');
                  reject(error);
                });
            });
          },
        },
        customization: {
          visual: {
            style: {
              theme: 'bootstrap',
            },
          },
        },
      };

      if (window.cardPaymentBrickController) {
        window.cardPaymentBrickController.unmount();
      }

      window.cardPaymentBrickController = await window.bricksBuilder.create(
        'cardPayment',
        'cardPaymentBrick_container',
        settings
      );
    } catch (error) {
      console.error('Error rendering card payment:', error);
      alert('Erro ao carregar o formulário de pagamento');
    }
  };

  const handleProcessPayment = async () => {
    if (!customerData.name || !customerData.email || !customerData.cpf) {
      alert('Por favor, preencha todos os dados do cliente');
      return;
    }

    setIsProcessing(true);

    try {
      const response = await fetch('/create_pix_payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: cart.total,
          email: customerData.email,
          payer_name: customerData.name,
          payer_cpf: customerData.cpf.replace(/\D/g, ''),
        }),
      });

      if (!response.ok) {
        throw new Error(`Erro ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      setPixData(data);
    } catch (error) {
      console.error('Error creating PIX payment:', error);
      alert(`Erro na criação do PIX:\n\n${error}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const formatCPF = (value: string) => {
    const numbers = value.replace(/\D/g, '');
    return numbers.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  };

  const handleCPFChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatCPF(e.target.value);
    setCustomerData({ ...customerData, cpf: formatted });
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <button 
          onClick={onBack}
          className="mb-8 flex items-center text-red-600 hover:text-red-800 transition-colors duration-200"
        >
          <ArrowLeft size={20} className="mr-2" />
          Voltar ao carrinho
        </button>

        <div className="bg-white rounded-xl shadow-lg p-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-8">Finalizar Compra</h1>

          {/* Order Summary */}
          <div className="mb-8 p-6 bg-gray-50 rounded-lg">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Resumo do Pedido</h2>
            {cart.items.map((item) => (
              <div key={item.id} className="flex justify-between items-center mb-2">
                <span>{item.quantity}x {item.product.name}</span>
                <span>R$ {(item.product.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
            <div className="border-t border-gray-300 pt-2 mt-4">
              <div className="flex justify-between items-center font-bold text-lg">
                <span>Total:</span>
                <span className="text-red-600">R$ {cart.total.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Customer Data Form */}
          <div className="mb-8 p-6 bg-gray-50 rounded-lg">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Dados do Cliente</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <User size={16} className="inline mr-1" />
                  Nome Completo
                </label>
                <input
                  type="text"
                  value={customerData.name}
                  onChange={(e) => setCustomerData({ ...customerData, name: e.target.value })}
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                  placeholder="Seu nome completo"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Mail size={16} className="inline mr-1" />
                  E-mail
                </label>
                <input
                  type="email"
                  value={customerData.email}
                  onChange={(e) => setCustomerData({ ...customerData, email: e.target.value })}
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                  placeholder="seu@email.com"
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <FileText size={16} className="inline mr-1" />
                  CPF
                </label>
                <input
                  type="text"
                  value={customerData.cpf}
                  onChange={handleCPFChange}
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                  placeholder="000.000.000-00"
                  maxLength={14}
                  required
                />
              </div>
            </div>
          </div>

          {/* Payment Method Selection */}
          {!paymentMethod && (
            <div className="mb-8">
              <h2 className="text-xl font-bold text-gray-800 mb-6">Escolha a forma de pagamento</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <button
                  onClick={() => {
                    setPaymentMethod('card');
                    setTimeout(renderCardPayment, 100);
                  }}
                  className="p-6 border-2 border-gray-200 rounded-lg hover:border-red-600 hover:bg-red-50 transition-all duration-200 flex items-center justify-center"
                >
                  <CreditCard size={32} className="mr-4 text-red-600" />
                  <div>
                    <h3 className="text-lg font-bold text-gray-800">Cartão de Crédito</h3>
                    <p className="text-gray-600">Pague com segurança</p>
                  </div>
                </button>
                <button
                  onClick={() => setPaymentMethod('pix')}
                  className="p-6 border-2 border-gray-200 rounded-lg hover:border-red-600 hover:bg-red-50 transition-all duration-200 flex items-center justify-center"
                >
                  <QrCode size={32} className="mr-4 text-red-600" />
                  <div>
                    <h3 className="text-lg font-bold text-gray-800">PIX</h3>
                    <p className="text-gray-600">Pagamento instantâneo</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Card Payment */}
          {paymentMethod === 'card' && (
            <div className="mb-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-gray-800">Pagamento com Cartão</h2>
                <button
                  onClick={() => {
                    setPaymentMethod(null);
                    if (window.cardPaymentBrickController) {
                      window.cardPaymentBrickController.unmount();
                    }
                  }}
                  className="text-red-600 hover:text-red-800"
                >
                  Alterar forma de pagamento
                </button>
              </div>
              <div id="cardPaymentBrick_container" style={{ minHeight: '400px' }}></div>
              {isProcessing && (
                <div className="mt-4 text-center">
                  <div className="inline-flex items-center px-4 py-2 bg-blue-100 text-blue-800 rounded-lg">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-800 mr-2"></div>
                    Processando pagamento...
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PIX Payment */}
          {paymentMethod === 'pix' && (
            <div className="mb-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-gray-800">Pagamento com PIX</h2>
                <button
                  onClick={() => {
                    setPaymentMethod(null);
                    setPixData(null);
                  }}
                  className="text-red-600 hover:text-red-800"
                >
                  Alterar forma de pagamento
                </button>
              </div>

              {!pixData ? (
                <div className="text-center">
                  <button
                    onClick={handleProcessPayment}
                    disabled={isProcessing}
                    className="bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-bold py-3 px-8 rounded-lg transition-colors duration-200"
                  >
                    {isProcessing ? 'Gerando PIX...' : 'Gerar PIX'}
                  </button>
                </div>
              ) : (
                <div className="bg-gray-50 p-6 rounded-lg">
                  <h3 className="text-lg font-bold text-gray-800 mb-4">PIX gerado com sucesso!</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="text-center">
                      <p className="mb-4">Escaneie o QR Code:</p>
                      <img 
                        src={`data:image/png;base64,${pixData.qr_code_base64}`} 
                        alt="QR Code PIX" 
                        className="mx-auto border rounded-lg"
                        style={{ width: '200px', height: '200px' }}
                      />
                    </div>
                    <div>
                      <p className="mb-4">Ou copie o código PIX:</p>
                      <textarea
                        value={pixData.qr_code}
                        readOnly
                        className="w-full h-32 p-3 border border-gray-300 rounded-lg bg-white text-xs"
                      />
                      <button
                        onClick={() => navigator.clipboard.writeText(pixData.qr_code)}
                        className="mt-2 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition-colors duration-200"
                      >
                        Copiar código
                      </button>
                    </div>
                  </div>
                  <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                    <p className="text-yellow-800">
                      <strong>Importante:</strong> Você tem 30 minutos para realizar o pagamento. 
                      Após a confirmação, você receberá um e-mail com os detalhes do pedido.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}