import React, { useState } from 'react';
import Header from './components/Header';
import Hero from './components/Hero';
import ProductGrid from './components/ProductGrid';
import VideoCarousel from './components/VideoCarousel';
import ContentSection from './components/ContentSection';
import TestimonialsSection from './components/TestimonialsSection';
import Footer from './components/Footer';
import Cart from './components/Cart';
import EnhancedCheckout from './components/EnhancedCheckout';
import Modal from './components/Modal';
import SupportPages from './components/SupportPages';
import { CartProvider } from './hooks/useCart';
import { PRODUCTS, Product } from './utils/constants';

function App() {
  const [currentView, setCurrentView] = useState<'home' | 'support' | 'checkout'>('home');
  const [currentSection, setCurrentSection] = useState<string>('home');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modal, setModal] = useState({ isOpen: false, title: '', message: '' });

  const handleNavigate = (section: string) => {
    if (['faq', 'shipping', 'returns', 'warranty', 'contact'].includes(section)) {
      setCurrentView('support');
      setCurrentSection(section);
    } else {
      setCurrentView('home');
      setCurrentSection(section);
      // Rola suavemente para a seção se não for a home
      if (section !== 'home') {
        setTimeout(() => scrollToSection(section), 0);
      }
    }
  };

  const handleBackToHome = () => {
    setCurrentView('home');
    setCurrentSection('home');
  };

  const handleCheckout = () => {
    setCurrentView('checkout');
  };

  const handleBuyNow = (product: Product) => {
    setSelectedProduct(product);
    setCurrentView('checkout');
  };

  const handleBackFromCheckout = () => {
    setCurrentView('home');
    setCurrentSection('home');
    setSelectedProduct(null);
  };

  const handleOrderComplete = (title: string, message: string) => {
    setModal({ isOpen: true, title, message });
  };

  const closeModal = () => {
    setModal({ isOpen: false, title: '', message: '' });
  };

  const scrollToSection = (sectionId: string) => {
    const element = document.getElementById(`${sectionId}-section`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  if (currentView === 'support') {
    return (
      <CartProvider>
        <div className="min-h-screen bg-gray-50">
          <SupportPages
            currentPage={currentSection}
            onBack={handleBackToHome}
            onShowModal={handleOrderComplete}
          />
          <Modal 
            isOpen={modal.isOpen}
            onClose={closeModal}
            title={modal.title}
            message={modal.message}
          />
        </div>
      </CartProvider>
    );
  }

  if (currentView === 'checkout') {
    return (
      <CartProvider>
        <div className="min-h-screen bg-gray-50">
          <EnhancedCheckout 
            onBack={handleBackFromCheckout} 
            selectedProduct={selectedProduct}
            onOrderComplete={handleOrderComplete}
          />
          <Modal 
            isOpen={modal.isOpen}
            onClose={closeModal}
            title={modal.title}
            message={modal.message}
          />
        </div>
      </CartProvider>
    );
  }

  return (
    <CartProvider>
      <div className="min-h-screen bg-white">
        <Header onNavigate={handleNavigate} onCartOpen={() => setIsCartOpen(true)} />
        
        <div id="home-section">
          <Hero onNavigate={handleNavigate} />
        </div>
        
        <div id="videos-section">
          <VideoCarousel />
        </div>
        
        <section id="products-section" className="py-20 bg-gray-50">
          <div className="max-w-7xl mx-auto px-4">
            <div className="text-center mb-16">
              <h2 className="text-4xl font-bold text-gray-800 mb-4">
                Nossos Produtos
              </h2>
              <p className="text-xl text-gray-600 max-w-3xl mx-auto">
                Formas de silicone premium para transformar sua experiência na cozinha
              </p>
            </div>
            <ProductGrid products={PRODUCTS} onBuyClick={() => setCurrentView('checkout')} />
            <ProductGrid products={PRODUCTS} onBuyClick={handleBuyNow} />
          </div>
        </section>
        
        <div id="content-section">
          <ContentSection />
        </div>
        
        <div id="testimonials-section">
          <TestimonialsSection />
        </div>
        
        <Footer onNavigate={handleNavigate} />
        
        <Cart
          isOpen={isCartOpen}
          onClose={() => setIsCartOpen(false)}
          onCheckout={handleCheckout}
        />
        
        <Modal 
          isOpen={modal.isOpen}
          onClose={closeModal}
          title={modal.title}
          message={modal.message}
        />
      </div>
    </CartProvider>
  );
}

export default App;