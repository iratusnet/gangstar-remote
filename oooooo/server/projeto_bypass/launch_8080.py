from app import app
print("Iniciando servidor Flask na porta 8080...")
app.run(host='0.0.0.0', port=8080, debug=False, threaded=True)
