import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Shield, Truck, QrCode, CreditCard, Tag, User, Mail, FileText, MapPin, Phone } from 'lucide-react';
import { useCart } from '../hooks/useCart';
import { PRODUCTS, API_KEYS, Product } from '../utils/constants';

declare global {
  interface Window {
    MercadoPago: any;
  }
}

interface EnhancedCheckoutProps {
  onBack: () => void;
  selectedProduct?: Product | null;
  onOrderComplete: (title: string, message: string) => void;
}

export default function EnhancedCheckout({ onBack, selectedProduct, onOrderComplete }: EnhancedCheckoutProps) {
  const { cart, addToCart, clearCart } = useCart();
  const [activePaymentTab, setActivePaymentTab] = useState<'pix' | 'card'>('pix');
  const [customerData, setCustomerData] = useState({
    name: '',
    email: '',
    cpf: '',
    address: '',
    whatsapp: '',
    cep: ''
  });
  const [shippingCost, setShippingCost] = useState(0);
  const [selectedShipping, setSelectedShipping] = useState<string>('');
  const [pixGenerated, setPixGenerated] = useState(false);
  const [pixData, setPixData] = useState<any>(null);
  const [isCardBrickRendered, setIsCardBrickRendered] = useState(false);
  const [shippingOptions, setShippingOptions] = useState<any[]>([]);
  const [isCalculatingShipping, setIsCalculatingShipping] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const cardBrickRef = useRef<any>(null);

  // Se um produto foi selecionado para compra direta, use ele; senão use o carrinho
  const cartTotal = selectedProduct ? selectedProduct.price : cart.total;
  const currentItems = selectedProduct ? [{ product: selectedProduct, quantity: 1, selectedColor: selectedProduct.colors[0] }] : cart.items;
  const finalTotal = cartTotal + shippingCost;

  // Produtos sugeridos (excluindo os que já estão no carrinho)
  const suggestedProducts = PRODUCTS.filter(product => 
    !currentItems.some(item => item.product.id === product.id)
  ).slice(0, 3);

  // Produtos com vídeos para exibir
  const productsWithVideos = currentItems.filter(item => item.product.videoUrl).map(item => item.product);

  useEffect(() => {
    // Inicializar MercadoPago quando o componente montar
    const initializeMercadoPago = () => {
      if (typeof window !== 'undefined' && window.MercadoPago) {
        try {
          window.mp = new window.MercadoPago(API_KEYS.MP_PUBLIC_KEY, {
            locale: 'pt-BR'
          });
          window.bricksBuilder = window.mp.bricks();
          console.log('MercadoPago inicializado com sucesso');
        } catch (error) {
          console.error('Erro ao inicializar MercadoPago:', error);
        }
      }
    };

    // Verificar se o script já foi carregado
    if (window.MercadoPago) {
      initializeMercadoPago();
    } else {
      // Aguardar o script carregar
      const checkMercadoPago = setInterval(() => {
        if (window.MercadoPago) {
          initializeMercadoPago();
          clearInterval(checkMercadoPago);
        }
      }, 100);

      // Limpar o intervalo após 10 segundos para evitar loop infinito
      setTimeout(() => clearInterval(checkMercadoPago), 10000);
    }
  }, []);

  useEffect(() => {
    // Renderizar brick de cartão quando a aba for ativada
    if (activePaymentTab === 'card' && !isCardBrickRendered && window.bricksBuilder) {
      renderCardPaymentBrick();
    }
  }, [activePaymentTab, finalTotal]);

  // Auto-calcular frete quando CEP for preenchido
  useEffect(() => {
    if (customerData.cep.length >= 8) {
      handleCalculateShipping();
    }
  }, [customerData.cep]);

  const renderCardPaymentBrick = async () => {
    if (!window.bricksBuilder || !window.mp) {
      console.error('MercadoPago não está inicializado');
      return;
    }

    try {
      // Limpar qualquer instância anterior
      if (cardBrickRef.current) {
        await cardBrickRef.current.unmount();
        cardBrickRef.current = null;
      }

      // Aguardar um pouco para garantir que o DOM está pronto
      await new Promise(resolve => setTimeout(resolve, 100));

      const settings = {
        initialization: {
          amount: finalTotal,
          payer: {
            email: customerData.email || 'test@test.com',
            firstName: customerData.name ? customerData.name.split(' ')[0] : 'Test',
            lastName: customerData.name ? customerData.name.split(' ').slice(1).join(' ') || 'User' : 'User',
            identification: {
              type: 'CPF',
              number: customerData.cpf ? customerData.cpf.replace(/\D/g, '') : '11111111111',
            },
          },
        },
        callbacks: {
          onReady: () => {
            console.log('Card payment brick ready');
            setIsCardBrickRendered(true);
          },
          onError: (error: any) => {
            console.error('Erro no brick de cartão:', error);
            onOrderComplete('Erro no Formulário', 'Houve um problema ao carregar o formulário de pagamento. Tente recarregar a página.');
          },
          onSubmit: async (formData: any) => {
            setIsProcessing(true);
            try {
              const response = await fetch('/process_payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ...formData,
                  transaction_amount: finalTotal,
                  payer: {
                    ...formData.payer,
                    email: customerData.email,
                    first_name: customerData.name ? customerData.name.split(' ')[0] : 'Test',
                    last_name: customerData.name ? customerData.name.split(' ').slice(1).join(' ') || 'User' : 'User',
                    identification: {
                      type: 'CPF',
                      number: customerData.cpf ? customerData.cpf.replace(/\D/g, '') : '11111111111',
                    },
                  },
                }),
              });
              
              if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
              }
              
              const data = await response.json();
              
              if (data.status === 'approved') {
                onOrderComplete('Pagamento Aprovado!', `Sua compra foi realizada com sucesso! ID: ${data.id}`);
                if (selectedProduct) {
                  // Compra direta - não limpar carrinho
                } else {
                  clearCart();
                }
                onBack();
              } else if (data.status === 'pending' || data.status === 'in_process') {
                onOrderComplete('Pagamento Pendente', `Seu pagamento está sendo processado. ID: ${data.id}`);
              } else {
                onOrderComplete('Pagamento Rejeitado', `Pagamento rejeitado: ${data.status_detail || data.status}. Tente outro cartão.`);
              }
            } catch (error) {
              console.error('Erro ao processar pagamento:', error);
              onOrderComplete('Erro no Pagamento', `Erro ao processar pagamento: ${error.message}`);
            } finally {
              setIsProcessing(false);
            }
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

      cardBrickRef.current = await window.bricksBuilder.create(
        'cardPayment',
        'cardPaymentBrick_container',
        settings
      );
      
      console.log('Card payment brick criado com sucesso');
    } catch (error) {
      console.error('Erro ao renderizar brick de cartão:', error);
      setIsCardBrickRendered(false);
      onOrderComplete('Erro no Formulário', 'Erro ao carregar formulário de pagamento. Tente recarregar a página.');
    }
  };

  const handleGeneratePix = async () => {
    if (!customerData.name || !customerData.email || !customerData.cpf) {
      onOrderComplete('Campos Obrigatórios', 'Por favor, preencha todos os dados do cliente (Nome, E-mail e CPF).');
      return;
    }

    // Validate CPF length
    const cleanCpf = customerData.cpf.replace(/\D/g, '');
    if (cleanCpf.length !== 11) {
      onOrderComplete('CPF Inválido', 'Por favor, digite um CPF válido com 11 dígitos.');
      return;
    }

    try {
      const response = await fetch('/create_pix_payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: finalTotal,
          name: customerData.name,
          email: customerData.email,
          cpf: customerData.cpf,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      setPixData(data);
      setPixGenerated(true);
    } catch (error) {
      console.error('Erro ao gerar PIX:', error);
      onOrderComplete('Erro no PIX', 'Erro ao gerar PIX. Verifique se o servidor está rodando e tente novamente.');
    }
  };

  const handleCalculateShipping = async () => {
    if (customerData.cep.length < 8) {
      return;
    }

    setIsCalculatingShipping(true);
    setShippingOptions([]);
    setSelectedShipping('');
    setShippingCost(0);

    try {
      // Usar o primeiro produto do carrinho ou o produto selecionado
      const productToShip = selectedProduct || currentItems[0]?.product;
      if (!productToShip) {
        onOrderComplete('Erro', 'Nenhum produto encontrado para calcular o frete.');
        return;
      }

      const response = await fetch('/calculate-shipping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          cep: customerData.cep.replace(/\D/g, ''), 
          product: productToShip 
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao calcular frete');
      }

      const options = await response.json();
      
      // Transformar para o formato esperado
      const formattedOptions = options.map((option: any, index: number) => ({
        id: `option-${index}`,
        name: option.name,
        days: `${option.delivery_time} dias úteis`,
        cost: option.price
      }));

      setShippingOptions(formattedOptions);
    } catch (error: any) {
      console.error('Erro ao calcular frete:', error);
      onOrderComplete('Erro no Frete', `Não foi possível calcular o frete: ${error.message}`);
    } finally {
      setIsCalculatingShipping(false);
    }
  };

  const formatCep = (value: string) => {
    const numbers = value.replace(/\D/g, '');
    return numbers.replace(/(\d{5})(\d{3})/, '$1-$2');
  };

  const formatCpf = (value: string) => {
    const numbers = value.replace(/\D/g, '');
    return numbers.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  };

  const formatPhone = (value: string) => {
    const numbers = value.replace(/\D/g, '');
    return numbers.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  };

  if (cart.total === 0 && !selectedProduct) {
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

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-6xl mx-auto px-4">
        <button 
          onClick={onBack}
          className="mb-8 flex items-center text-red-600 hover:text-red-800 transition-colors duration-200"
        >
          <ArrowLeft size={20} className="mr-2" />
          Voltar ao carrinho
        </button>

        {/* Seção de Pagamento */}
        <div className="bg-white rounded-xl shadow-lg p-8 mb-6">
          {/* Formulário de Dados do Cliente */}
          <div className="mb-8 p-6 bg-gray-50 rounded-lg">
            <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center">
              <User className="mr-2 text-blue-600" size={20} />
              Dados do Cliente
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <User size={16} className="inline mr-1" />
                  Nome Completo
                </label>
                <input
                  type="text"
                  value={customerData.name}
                  onChange={(e) => setCustomerData({...customerData, name: e.target.value})}
                  placeholder="Digite seu nome completo"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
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
                  onChange={(e) => setCustomerData({...customerData, email: e.target.value})}
                  placeholder="Digite seu e-mail"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <FileText size={16} className="inline mr-1" />
                  CPF
                </label>
                <input
                  type="text"
                  value={customerData.cpf}
                  onChange={(e) => setCustomerData({...customerData, cpf: formatCpf(e.target.value)})}
                  placeholder="000.000.000-00"
                  maxLength={14}
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Phone size={16} className="inline mr-1" />
                  WhatsApp
                </label>
                <input
                  type="text"
                  value={customerData.whatsapp}
                  onChange={(e) => setCustomerData({...customerData, whatsapp: formatPhone(e.target.value)})}
                  placeholder="(11) 99999-9999"
                  maxLength={15}
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <MapPin size={16} className="inline mr-1" />
                  CEP
                </label>
                <input
                  type="text"
                  value={customerData.cep}
                  onChange={(e) => setCustomerData({...customerData, cep: formatCep(e.target.value)})}
                  placeholder="00000-000"
                  maxLength={9}
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <MapPin size={16} className="inline mr-1" />
                  Endereço Completo
                </label>
                <input
                  type="text"
                  value={customerData.address}
                  onChange={(e) => setCustomerData({...customerData, address: e.target.value})}
                  placeholder="Rua, número, bairro, cidade, estado"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Calculadora de Frete */}
          <div className="mb-8 p-6 bg-gray-50 rounded-lg">
            <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center">
              <Truck className="mr-2 text-blue-600" size={20} />
              Calcular Frete
            </h3>
            
            {isCalculatingShipping && (
              <div className="text-center py-4">
                <div className="inline-flex items-center px-4 py-2 bg-blue-100 text-blue-800 rounded-lg">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-800 mr-2"></div>
                  Calculando frete com Melhor Envio...
                </div>
              </div>
            )}
            
            {shippingOptions.length > 0 && (
              <div className="space-y-3">
                {shippingOptions.map((option) => (
                  <div
                    key={option.id}
                    onClick={() => {
                      setSelectedShipping(option.id);
                      setShippingCost(option.cost);
                    }}
                    className={`flex items-center p-4 border rounded-lg cursor-pointer transition-colors duration-200 ${
                      selectedShipping === option.id
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="shipping"
                      checked={selectedShipping === option.id}
                      onChange={() => {}}
                      className="mr-4"
                    />
                    <div className="flex-1">
                      <div className="font-medium">{option.name}</div>
                      <div className="text-sm text-gray-600">{option.days}</div>
                    </div>
                    <div className="font-bold text-blue-600">
                      R$ {option.cost.toFixed(2).replace('.', ',')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Calculadora de Frete */}
        <div className="bg-white rounded-xl shadow-lg p-8 mb-6">
          <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center">
            <Truck className="mr-3 text-blue-600" size={28} />
            Frete e Entrega
          </h2>
          
          {shippingOptions.length > 0 && (
            <div className="space-y-3">
              {shippingOptions.map((option) => (
                <div
                  key={option.id}
                  onClick={() => {
                    setSelectedShipping(option.id);
                    setShippingCost(option.cost);
                  }}
                  className={`flex items-center p-4 border rounded-lg cursor-pointer transition-colors duration-200 ${
                    selectedShipping === option.id
                      ? 'border-blue-600 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="shipping"
                    checked={selectedShipping === option.id}
                    onChange={() => {}}
                    className="mr-4"
                  />
                  <div className="flex-1">
                    <div className="font-medium">{option.name}</div>
                    <div className="text-sm text-gray-600">{option.days}</div>
                  </div>
                  <div className="font-bold text-blue-600">
                    R$ {option.cost.toFixed(2).replace('.', ',')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Seção de Pagamento */}
        <div className="bg-white rounded-xl shadow-lg p-8 mb-6">
          <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center">
            <Shield className="mr-3 text-blue-600" size={28} />
            Formas de Pagamento
          </h2>

          {/* Abas de Pagamento */}
          <div className="flex mb-6 border-b">
            <button
              onClick={() => setActivePaymentTab('pix')}
              className={`px-6 py-3 font-medium rounded-t-lg transition-colors duration-200 ${
                activePaymentTab === 'pix'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              <QrCode className="inline mr-2" size={20} />
              PIX
            </button>
            <button
              onClick={() => setActivePaymentTab('card')}
              className={`px-6 py-3 font-medium rounded-t-lg ml-1 transition-colors duration-200 ${
                activePaymentTab === 'card'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              <CreditCard className="inline mr-2" size={20} />
              Cartão de Crédito
            </button>
          </div>

          {/* Conteúdo PIX */}
          {activePaymentTab === 'pix' && (
            <div className="flex flex-col lg:flex-row gap-8">
              <div className="flex-1">
                <p className="text-gray-600 mb-4">
                  Pague com PIX e receba a confirmação instantaneamente. Seu pedido será processado mais rápido!
                </p>
                
                {!pixGenerated ? (
                  <div>
                    <p className="font-medium mb-3">Instruções:</p>
                    <ol className="list-decimal list-inside text-gray-600 mb-6 space-y-1">
                      <li>Clique em "Gerar PIX para Pagamento"</li>
                      <li>Escaneie o QR Code com o aplicativo do seu banco</li>
                      <li>Conclua o pagamento</li>
                    </ol>
                    <button
                      onClick={handleGeneratePix}
                      className="bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-6 rounded-lg transition-colors duration-200 flex items-center"
                    >
                      <QrCode className="mr-2" size={20} />
                      Gerar PIX para Pagamento
                    </button>
                  </div>
                ) : (
                  <div className="text-center">
                    <p className="text-green-600 font-medium mb-4">PIX gerado com sucesso!</p>
                  </div>
                )}
              </div>

              {pixGenerated && pixData && (
                <div className="lg:w-80 text-center">
                  <img 
                    src={`data:image/png;base64,${pixData.qr_code_base64}`}
                    alt="QR Code PIX"
                    className="mx-auto border rounded-lg p-2 mb-4"
                    style={{ width: '200px', height: '200px' }}
                  />
                  <p className="font-medium mb-2">
                    Valor total: <strong>R$ {finalTotal.toFixed(2).replace('.', ',')}</strong>
                  </p>
                  <div className="text-xs text-gray-600 break-all">
                    <strong>Código Copia e Cola:</strong>
                    <div className="bg-gray-100 p-2 rounded mt-1 font-mono">
                      {pixData.qr_code}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Conteúdo Cartão */}
          {activePaymentTab === 'card' && (
            <div>
              <div id="cardPaymentBrick_container" style={{ minHeight: '400px' }}></div>
            </div>
          )}
        </div>

        {/* Vídeos dos Produtos */}
        {productsWithVideos.length > 0 && (
          <div className="bg-white rounded-xl shadow-lg p-8 mb-6">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Veja seus produtos em ação</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {productsWithVideos.map((product) => (
                <div key={product.id} className="space-y-4">
                  <h3 className="font-semibold text-lg">{product.name}</h3>
                  <div className="aspect-video bg-gray-100 rounded-lg overflow-hidden">
                    <iframe
                      src={product.videoUrl}
                      width="100%"
                      height="100%"
                      frameBorder="0"
                      allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share"
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="rounded-lg"
                    ></iframe>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Sugestões de Produtos */}
        {suggestedProducts.length > 0 && (
          <div className="bg-white rounded-xl shadow-lg p-8 mb-6">
            <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center">
              <Tag className="mr-3 text-blue-600" size={28} />
              Aproveite e adicione mais itens
            </h2>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {suggestedProducts.map((product) => (
                <div key={product.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="h-48 mb-4">
                    <img
                      src={product.image}
                      alt={product.name}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <h3 className="font-medium mb-2 h-12 overflow-hidden">{product.name}</h3>
                  <div className="text-lg font-bold text-red-600 mb-4">
                    R$ {product.price.toFixed(2).replace('.', ',')}
                  </div>
                  <button
                    onClick={() => addToCart(product, product.colors[0])}
                    className="w-full bg-gray-100 hover:bg-blue-600 hover:text-white border border-blue-600 text-blue-600 font-medium py-2 px-4 rounded-lg transition-colors duration-200"
                  >
                    Adicionar
                  </button>
                  <div className="mt-2 text-center">
                    <span className="bg-green-100 text-green-800 text-xs font-medium px-2 py-1 rounded-full">
                      15% OFF na compra
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Resumo do Pedido */}
        <div className="bg-white rounded-xl shadow-lg p-8">
          <h2 className="text-2xl font-bold text-gray-800 mb-6">Resumo do Pedido</h2>
          
          {currentItems.map((item) => (
            <div key={item.id} className="flex justify-between items-center mb-2">
              <span>{item.quantity}x {item.product.name}</span>
              <span>R$ {(item.product.price * item.quantity).toFixed(2).replace('.', ',')}</span>
            </div>
          ))}
          
          {shippingCost > 0 && (
            <div className="flex justify-between items-center mb-2 text-gray-600">
              <span>Frete</span>
              <span>R$ {shippingCost.toFixed(2).replace('.', ',')}</span>
            </div>
          )}
          
          {/* Desconto nos produtos sugeridos */}
          {suggestedProducts.length > 0 && cart.items.some(item => suggestedProducts.some(sp => sp.id === item.product.id)) && (
            <div className="flex justify-between items-center mb-2 text-green-600">
              <span>Desconto (15%)</span>
              <span>- R$ {(cartTotal * 0.15).toFixed(2).replace('.', ',')}</span>
            </div>
          )}
          
          <div className="border-t border-gray-300 pt-4 mt-4">
            <div className="flex justify-between items-center font-bold text-xl">
              <span>Total:</span>
              <span className="text-red-600">
                R$ {(finalTotal - (suggestedProducts.length > 0 && cart.items.some(item => suggestedProducts.some(sp => sp.id === item.product.id)) ? cartTotal * 0.15 : 0)).toFixed(2).replace('.', ',')}
              </span>
            </div>
          </div>
        </div>

        {/* Informações de Segurança */}
        <div className="text-center mt-6 text-gray-600 flex items-center justify-center">
          <Shield className="mr-2 text-green-600" size={20} />
          <span>Pagamento 100% seguro | Seus dados estão protegidos</span>
        </div>
      </div>
    </div>
  );
}