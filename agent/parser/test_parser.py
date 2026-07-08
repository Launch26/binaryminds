from agent.parser import parse_and_validate

TEST_CASES = [
    "Send the navigation package from Aegis to Caelum immediately",
    "Route emergency data from Boreas to Fenix as fast as possible",
    "Transmit core logs from Dawn to Elysium, payload: SYSTEM_REPORT_7",
    "caelum needs the update from aegis",                # lowercase test
    "Get the data from Earth to Mars",                   # invalid planets — should raise
]

def run_tests():
    for text in TEST_CASES:
        print(f"\nInput : {text}")
        try:
            result = parse_and_validate(text)
            print(f"Output: origin={result.origin_id}, dest={result.destination_id}, payload={result.payload!r}")
        except ValueError as e:
            print(f"Error : {e}")

if __name__ == "__main__":
    run_tests()
